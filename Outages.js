/**
 * Every outage since the page opened.
 *
 * A ping is "bad" if no reply came back within BAD_PING_MS, or the reply took
 * longer than that (the same 2s CanvasGraph uses for a "death"). Over a
 * WebSocket a short dropout often shows up as a burst of very late replies
 * rather than lost ones, so both count. An outage is a run of consecutive bad
 * pings, from the first bad one to the next good one.
 *
 * Kept separately from Graphics' pings so it survives that history being pruned.
 */
class OutageLog {

    static BAD_PING_MS = 2000

    // Attempts not yet classified, oldest first (normally only the last 2-3)
    queue = []
    // Finished outages, oldest first: {start, end, badPings}
    outages = []
    // Outage in progress: {start, lastBad, badPings}
    current = null
    // Times the browser had this page asleep (tab hidden: frozen, or its timers
    // throttled), oldest first: {from, to}. Nothing was measured, so not outages.
    asleep = []
    since = new Date().getTime()

    // Sleeps this close together are listed as one (a throttled tab wakes about once a minute)
    static MERGE_ASLEEP_MS = 5000

    addAttempt(timePingWasSent) {
        this.queue.push(timePingWasSent);
    }

    /**
     * Classify every attempt that's settled: replied, or too old to be good.
     * `replyMs(t)` is the round trip for the ping sent at t, or undefined.
     */
    resolve(now, replyMs) {
        while (this.queue.length) {
            const t = this.queue[0];
            const ms = replyMs(t);

            if (ms === undefined && now - t < OutageLog.BAD_PING_MS) {
                // Still in flight: may yet come back in time
                break;
            }

            this.queue.shift();

            if (ms !== undefined && ms <= OutageLog.BAD_PING_MS) {
                // Good ping: ends any outage in progress
                if (this.current) {
                    this.outages.push({start: this.current.start, end: t, badPings: this.current.badPings});
                    this.current = null;
                }
            } else {
                if (!this.current) {
                    this.current = {start: t, lastBad: t, badPings: 0};
                }
                this.current.lastBad = t;
                this.current.badPings++;
            }
        }
    }

    /**
     * The stats are restarting (tab was hidden a long time): close any outage
     * in progress at its last bad ping, and forget in-flight attempts
     */
    closeForReset() {
        this.closeCurrent();
        this.queue = [];
    }

    /**
     * The browser had this page asleep from `from` to `to`. `lost` are the
     * attempts still in flight when it fell asleep: drop them (their round trip
     * includes the sleep). Settle the rest as of `from`, and end any outage in
     * progress at its last bad ping: we can't tell how long it went on.
     */
    addAsleep(from, to, lost, replyMs) {
        this.queue = this.queue.filter(t => !lost.includes(t));
        this.resolve(from, replyMs);
        this.closeCurrent();

        const last = this.asleep[this.asleep.length - 1];
        if (last && from - last.to < OutageLog.MERGE_ASLEEP_MS) {
            last.to = to;
        } else {
            this.asleep.push({from, to});
        }
    }

    /**
     * Did the page sleep at any point between `start` and `end`?
     */
    wasAsleepDuring(start, end) {
        // Newest first: only the last one or two can matter
        for (let i = this.asleep.length - 1; i >= 0 && this.asleep[i].to > start; i--) {
            if (this.asleep[i].from < end) {
                return true;
            }
        }
        return false;
    }

    closeCurrent() {
        if (this.current) {
            this.outages.push({start: this.current.start, end: this.current.lastBad + 1000, badPings: this.current.badPings});
            this.current = null;
        }
    }

    count() {
        return this.outages.length + (this.current ? 1 : 0);
    }

    getHtml(now) {
        const outages = this.outages.map(o => ({...o, ongoing: false}));
        if (this.current) {
            outages.push({start: this.current.start, end: now, badPings: this.current.badPings, ongoing: true});
        }
        const asleep = this.asleep.map(a => ({start: a.from, end: a.to, asleep: true}));

        const since = new Date(this.since).toLocaleTimeString();
        const duration = o => o.end - o.start;
        const sum = rows => rows.reduce((total, o) => total + duration(o), 0);

        let summary = `<p>No outages since ${since}.</p>`;
        if (outages.length) {
            summary = `<p>${outages.length} outage${outages.length === 1 ? '' : 's'} since ${since} &middot;
               total ${OutageLog.formatDuration(sum(outages))} &middot;
               longest ${OutageLog.formatDuration(Math.max(...outages.map(duration)))}</p>`;
        }
        if (asleep.length) {
            summary += `<p style="color: #888;">Grey: the browser had this page asleep (tab hidden), so nothing was
               measured and it isn't counted as an outage &middot;
               ${asleep.length} time${asleep.length === 1 ? '' : 's'}, ${OutageLog.formatDuration(sum(asleep))} in all</p>`;
        }

        if (!outages.length && !asleep.length) {
            return summary;
        }

        let html = '';
        // Newest first
        for (const o of [...outages, ...asleep].sort((a, b) => b.start - a.start)) {
            const style = o.asleep ? 'color: #888;' : o.ongoing ? 'background: red;' : '';
            html += `<tr style="${style}">
                <td>${new Date(o.start).toLocaleTimeString()}</td>
                <td>${o.ongoing ? 'ongoing' : new Date(o.end).toLocaleTimeString()}</td>
                <td>${OutageLog.formatDuration(duration(o))}</td>
                <td>${o.asleep ? 'asleep' : o.badPings}</td>
            </tr>`;
        }

        return `
            ${summary}
            <table>
                <thead>
                    <tr>
                        <th>Started</th>
                        <th>Ended</th>
                        <th>Duration</th>
                        <th title="Pings with no reply, or a reply slower than ${OutageLog.BAD_PING_MS}ms">Bad pings</th>
                    </tr>
                </thead>
                <tbody>
                    ${html}
                </tbody>
            </table>
        `;
    }

    static formatDuration(ms) {
        const s = Math.round(ms / 1000);
        if (s < 60) {
            return `${s} s`;
        }
        if (s < 3600) {
            return `${Math.floor(s / 60)} min ${s % 60} s`;
        }
        return `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`;
    }
}
