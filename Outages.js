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
    since = new Date().getTime()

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
        if (this.current) {
            this.outages.push({start: this.current.start, end: this.current.lastBad + 1000, badPings: this.current.badPings});
            this.current = null;
        }
        this.queue = [];
    }

    count() {
        return this.outages.length + (this.current ? 1 : 0);
    }

    getHtml(now) {
        const rows = this.outages.map(o => ({...o, ongoing: false}));
        if (this.current) {
            rows.push({start: this.current.start, end: now, badPings: this.current.badPings, ongoing: true});
        }

        const since = new Date(this.since).toLocaleTimeString();

        if (!rows.length) {
            return `<p>No outages since ${since}.</p>`;
        }

        const durations = rows.map(o => o.end - o.start);
        const total = durations.reduce((a, b) => a + b, 0);
        const longest = Math.max(...durations);

        let html = '';
        // Newest first
        for (let i = rows.length - 1; i >= 0; i--) {
            const o = rows[i];
            html += `<tr style="${o.ongoing ? 'background: red;' : ''}">
                <td>${new Date(o.start).toLocaleTimeString()}</td>
                <td>${o.ongoing ? 'ongoing' : new Date(o.end).toLocaleTimeString()}</td>
                <td>${OutageLog.formatDuration(durations[i])}</td>
                <td>${o.badPings}</td>
            </tr>`;
        }

        return `
            <p>${rows.length} outage${rows.length === 1 ? '' : 's'} since ${since} &middot;
               total ${OutageLog.formatDuration(total)} &middot;
               longest ${OutageLog.formatDuration(longest)}</p>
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
