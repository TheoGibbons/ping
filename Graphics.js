class Graphics {

    // Pings that came back, sorted by timePingWasSent. Only the last KEEP_MS are
    // kept (enough for the canvas); the whole-session row uses `totals` instead.
    pings = []
    // Every ping we tried to send (including while disconnected), sorted, last KEEP_MS
    attempts = []
    // timePingWasSent -> round trip ms, for every kept ping (spots in-flight attempts)
    replied = new Map()
    // Running whole-session stats, so the summary row never rescans history
    totals = Graphics.emptyTotals()
    // Every outage since the page opened (survives pruning and resets)
    outageLog = new OutageLog()

    tableHolder = null;
    outagesHolder = null;
    // [{button, panel, label()}] for the Show/Hide buttons
    toggles = [];
    body = null;
    slowPingThresholdMs = 900
    // A ping with no reply yet is "in flight", not missing, until it's this old
    // (matches CanvasGraph.deathMaxPing)
    pendingGraceMs = 2000
    startUpTime
    started = false
    // {minX, maxX, now} of the last graph drawn (null until one is)
    graphScale = null
    // GraphHover, if the page has one
    hover = null
    // Last time the page got to run (see awake), null to not look back
    lastAwakeAt = null

    // Canvas shows the last hour, bands the last 5 min: keep a bit over an hour
    static KEEP_MS = 65 * 60 * 1000
    // Median histogram has 1ms buckets up to here; slower pings share the last bucket
    static HISTOGRAM_MAX_MS = 60 * 1000
    // Something runs at least every second (a tick, a reply, a redraw), so this
    // long with nothing running means the browser had the page asleep
    static ASLEEP_AFTER_MS = 3000

    static emptyTotals() {
        return {
            attempts: 0,
            replies: 0,
            sum: 0,
            min: null,
            max: null,
            slowPings: 0,
            histogram: new Uint32Array(Graphics.HISTOGRAM_MAX_MS + 1),
        };
    }

    constructor() {
        this.tableHolder = document.querySelector('#text-table');
        this.outagesHolder = document.querySelector('#outages');

        this.toggles = [
            {button: document.querySelector('#toggle-table'), panel: this.tableHolder, label: () => 'table'},
            {button: document.querySelector('#toggle-outages'), panel: this.outagesHolder, label: () => `outages (${this.outageLog.count()})`},
        ].filter(toggle => toggle.button && toggle.panel);

        for (const toggle of this.toggles) {
            toggle.button.addEventListener('click', () => {
                toggle.panel.hidden = !toggle.panel.hidden;
                this.updateToggleButtons();
                if (!toggle.panel.hidden && this.started) {
                    this.redrawPingGrid();
                }
            });
        }

        this.updateToggleButtons();
    }

    updateToggleButtons() {
        for (const {button, panel, label} of this.toggles) {
            const text = `${panel.hidden ? 'Show' : 'Hide'} ${label()}`;
            if (button.textContent !== text) {
                button.textContent = text;
            }
            button.setAttribute('aria-expanded', String(!panel.hidden));
        }
    }

    /**
     * Redrawing is driven by the ping ticks (see index.js) rather than its own
     * timer, so the table is always drawn at the same point between two pings
     */
    startDrawingIfNot() {

        if (!this.started) {

            this.body = document.body;
            this.startUpTime = new Date().getTime();

            this.started = true;

        }

    }

    /**
     * Forget all pings and start the stats from now
     */
    reset() {
        // Outages since the page opened are kept; just close any in progress
        this.outageLog.closeForReset();
        this.pings = [];
        this.attempts = [];
        this.replied = new Map();
        this.totals = Graphics.emptyTotals();
        this.startUpTime = new Date().getTime();
        // Fresh stats: whatever happened before doesn't matter now
        this.lastAwakeAt = null;
    }

    /**
     * Called first thing whenever the page gets to run. If it hasn't for a
     * while, the browser had it asleep (hidden tab frozen, or its timers
     * throttled): we could neither send pings nor read replies, which isn't the
     * network being down. Every entry point calls this before touching the
     * stats, since after a sleep any of them (a reply, the redraw timer, a
     * click) can run first.
     */
    awake(now) {
        if (this.lastAwakeAt !== null && now - this.lastAwakeAt >= Graphics.ASLEEP_AFTER_MS) {
            console.log(`Page was asleep for ${now - this.lastAwakeAt} ms: not counted as an outage`);
            this.addAsleep(this.lastAwakeAt, now);
        }
        this.lastAwakeAt = now;
    }

    addAttempt(timePingWasSent) {

        this.awake(timePingWasSent);

        // Ticks are in time order, so a push keeps this sorted
        this.attempts.push(timePingWasSent)
        this.totals.attempts++;
        this.outageLog.addAttempt(timePingWasSent);

    }

    /**
     * The page was asleep from `from` to `to` (see awake): keep that out of the
     * stats and the outage log
     */
    addAsleep(from, to) {
        // Pings still in flight when we fell asleep: their round trip now includes
        // the sleep, so whatever comes back means nothing. Forget them.
        const lost = [];
        for (let i = this.attempts.length - 1; i >= 0 && this.attempts[i] > from - this.pendingGraceMs; i--) {
            if (!this.replied.has(this.attempts[i])) {
                lost.push(this.attempts[i]);
                this.attempts.splice(i, 1);
            }
        }
        this.totals.attempts -= lost.length;

        this.outageLog.addAsleep(from, to, lost, t => this.replied.get(t));
    }

    addNewPing(timePingWasSent, ping) {

        this.awake(timePingWasSent + ping);

        // Ignore late replies from before a reset, duplicates, and replies we only
        // got to read after a sleep (their round trip includes the sleep)
        if (
            timePingWasSent < this.startUpTime ||
            this.replied.has(timePingWasSent) ||
            this.outageLog.wasAsleepDuring(timePingWasSent, timePingWasSent + ping)
        ) {
            return;
        }

        // Replies almost always arrive in order, so this is nearly always a push
        let i = this.pings.length;
        while (i > 0 && this.pings[i - 1].timePingWasSent > timePingWasSent) {
            i--;
        }
        this.pings.splice(i, 0, {timePingWasSent, ping});
        this.replied.set(timePingWasSent, ping);

        const totals = this.totals;
        totals.replies++;
        totals.sum += ping;
        totals.min = totals.min === null ? ping : Math.min(totals.min, ping);
        totals.max = totals.max === null ? ping : Math.max(totals.max, ping);
        if (ping > this.slowPingThresholdMs) {
            totals.slowPings++;
        }
        totals.histogram[Math.min(Math.max(0, Math.round(ping)), Graphics.HISTOGRAM_MAX_MS)]++;

    }

    /**
     * Drop pings/attempts too old to be drawn or used by any band
     */
    prune(now) {
        const cutoff = now - Graphics.KEEP_MS;

        const p = Utils.lowerBound(this.pings, cutoff, ping => ping.timePingWasSent);
        if (p > 0) {
            for (let i = 0; i < p; i++) {
                this.replied.delete(this.pings[i].timePingWasSent);
            }
            this.pings.splice(0, p);
        }

        const a = Utils.lowerBound(this.attempts, cutoff);
        if (a > 0) {
            this.attempts.splice(0, a);
        }
    }

    redrawPingGrid() {
        let now = new Date().getTime();     // Now

        this.awake(now);

        // Bookkeeping runs even while hidden, so the outage log stays complete
        this.prune(now);
        this.outageLog.resolve(now, t => this.replied.get(t));

        if (document.hidden) {
            // Tab is not visible
            return;
        }

        this.updateToggleButtons();

        if (this.outagesHolder && !this.outagesHolder.hidden) {
            this.outagesHolder.innerHTML = this.outageLog.getHtml(now);
        }

        // If no pings came back in the last 5-seconds (and some should have) change background to red
        const lastFiveSeconds = this.getStats(now, now - 5000, now - 1000);
        this.body.style.backgroundColor = lastFiveSeconds && this.isDead(lastFiveSeconds) ? 'red' : '';

        const drawCanvasTimeStart = performance.now();
        const graph = new CanvasGraph(this.pings, this.startUpTime, now, this.outageLog.asleep);
        graph.drawCanvasTable();
        // The time range just drawn, so the hover popover can map the mouse to a time
        this.graphScale = {minX: graph.minX, maxX: graph.maxX, now};
        this.hover?.refresh();
        const drawCanvasTime = performance.now() - drawCanvasTimeStart;

        if (this.tableHolder.hidden) {
            // Nothing to build
            return;
        }

        const drawTableStartTime = performance.now();
        let html = this.getTableHtml(now);
        const drawTableTime = performance.now() - drawTableStartTime;

        html += `<div style="color: ${drawTableTime > 5 ? '#FF0000' : '#e7e7e7'}">${Utils.roundToTwoSignificantFigures(drawTableTime)} milliseconds to draw table</div>`;
        html += `<div style="color: ${drawCanvasTime > 5 ? '#FF0000' : '#e7e7e7'}">${Utils.roundToTwoSignificantFigures(drawCanvasTime)} milliseconds to draw canvas</div>`;

        this.tableHolder.innerHTML = html

    }

    getTableHtml(now) {

        let bands = this.getBands(now);

        let html = '';

        for (let band of bands) {
            html += `<tr style="${this.getRowStyle(band)}">
                <td>${band.name}</td>
                <td>${band.mean ?? '–'}</td>
                <td>${band.median ?? '–'}</td>
                <td>${band.min ?? '–'}</td>
                <td>${band.max ?? '–'}</td>
                <td style="${this.getSlowPingsColStyle(band)}">${band.slowPings}</td>
                <td style="${this.getMissingColStyle(band)}">${band.missingPings}</td>
                <td>${band.percentageUpTime === null ? '–' : band.percentageUpTime + '%'}</td>
            </tr>`
        }

        html = `
            <table>
                <thead>
                    <tr>
                        <th>Time</th>
                        <th>Mean</th>
                        <th>Median</th>
                        <th>Min</th>
                        <th>Max</th>
                        <th title="Number of pings that took longer than ${this.slowPingThresholdMs}ms">Slow Pings</th>
                        <th title="In 30seconds there sould be 30 pings. This is a count of how many pings are missing">Missing</th>
                        <th>Uptime</th>
                    </tr>
                </thead>
                <tbody>
                    ${html}
                </tbody>
            </table>
        `;

        return html;

    }

    getStats(now, start, end) {

        // If start is before this.startUpTime return reutrn null
        if (start < this.startUpTime) {
            return null;
        }

        // Half-open [start, end) so a ping on a boundary isn't counted in two bands.
        // Both arrays are sorted, so binary search for the band instead of scanning everything.
        const pings = this.pings.slice(
            Utils.lowerBound(this.pings, start, ping => ping.timePingWasSent),
            Utils.lowerBound(this.pings, end, ping => ping.timePingWasSent),
        );
        const attemptsFrom = Utils.lowerBound(this.attempts, start);
        const attemptsTo = Utils.lowerBound(this.attempts, end);

        let mean = null;
        let median = null;
        let min = null;
        let max = null;

        if (pings.length) {
            let times = pings.map(ping => ping.ping);
            times.sort((a, b) => a - b);

            mean = Math.round(times.reduce((a, b) => a + b) / times.length);
            median = times[Math.floor(times.length / 2)];
            min = times[0];
            max = times[times.length - 1];
        }

        // Write the name
        const startPretty = Utils.prettySeconds(now, start);
        const endPretty = Utils.prettySeconds(now, end);
        let name = `${startPretty} -> ${endPretty}`;

        // Calculate missing pings from what was actually sent in this band (counting
        // from the clock was off by one depending on timer phase: -1 missing, 125%).
        // Pings still waiting for a reply aren't missing yet, so leave them out.
        const inFlight = this.countInFlight(now, attemptsFrom, attemptsTo);
        const expectedPings = attemptsTo - attemptsFrom - inFlight;
        const missingPings = Math.max(0, expectedPings - pings.length);

        const slowPings = pings.filter(ping => ping.ping > this.slowPingThresholdMs).length;

        return {name, mean, median, min, max, slowPings, missingPings, percentageUpTime: this.upTime(missingPings, expectedPings)};
    }

    /**
     * The whole-session row, from the running totals (no scan of history)
     */
    getSummaryStats(now) {
        const totals = this.totals;

        const inFlight = this.countInFlight(now, 0, this.attempts.length);
        const expectedPings = totals.attempts - inFlight;
        const missingPings = Math.max(0, expectedPings - totals.replies);

        return {
            name: `${Utils.prettySeconds(now, this.startUpTime)} -> now`,
            mean: totals.replies ? Math.round(totals.sum / totals.replies) : null,
            median: this.histogramMedian(),
            min: totals.min,
            max: totals.max,
            slowPings: totals.slowPings,
            missingPings,
            percentageUpTime: this.upTime(missingPings, expectedPings),
        };
    }

    /**
     * Attempts in this.attempts[from, to) with no reply that are still young
     * enough to be in flight. Only the newest couple of attempts can be, so
     * walk back from the end.
     */
    countInFlight(now, from, to) {
        let count = 0;
        for (let i = to - 1; i >= from; i--) {
            const t = this.attempts[i];
            if (now - t >= this.pendingGraceMs) {
                break;
            }
            if (!this.replied.has(t)) {
                count++;
            }
        }
        return count;
    }

    upTime(missingPings, expectedPings) {
        return expectedPings
            ? Math.round((1 - missingPings / expectedPings) * 100 * 1000) / 1000
            : null;
    }

    /**
     * Same definition as the bands: the value at index floor(n / 2) when sorted
     */
    histogramMedian() {
        const n = this.totals.replies;
        if (!n) {
            return null;
        }
        const target = Math.floor(n / 2);
        const histogram = this.totals.histogram;
        let seen = 0;
        for (let ms = 0; ms < histogram.length; ms++) {
            seen += histogram[ms];
            if (seen > target) {
                return ms;
            }
        }
        return null;
    }

    getBands(now) {

        let bands = [];

        for (
            let start = now - (1000 * 60 * 5),      // 5 mins ago
                end;
            start < now - (1000 * 30);
            start = end
        ) {
            end = start + 1000 * 30

            bands.push(this.getStats(now, start, end));
        }

        // Add 1 sec ago and 5 secs ago
        bands.push(this.getStats(now, now - 30000, now - 15000));             // last 30 seconds
        bands.push(this.getStats(now, now - 15000, now - 5000));             // last 15 seconds
        bands.push(this.getStats(now, now - 5000, now - 1000));             // last 5 seconds
        bands.push(this.getStats(now, now - 1000, now));             // last second

        bands.reverse()

        // Add summary
        bands.push(this.getSummaryStats(now));

        // filter
        bands = bands.filter(band => band !== null);

        return bands;
    }

    /**
     * Pings were due in this band and none came back (a band with only an
     * in-flight ping is just waiting, not dead)
     */
    isDead(band) {
        return band.max === null && band.missingPings > 0;
    }

    getRowStyle(band) {
        if (this.isDead(band)) {
            return 'background: red;'
        }

        if (band.max > this.slowPingThresholdMs) {
            return 'background: orange;'
        }

        return '';
    }

    getSlowPingsColStyle(band) {
        if (band.slowPings > 1) {
            return 'outline: 2px solid blue;'
        }

        return '';
    }

    getMissingColStyle(band) {
        if (band.missingPings > 1) {
            return 'outline: 2px solid blue;'
        }

        return '';
    }

}
