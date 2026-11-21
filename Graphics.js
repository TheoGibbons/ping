class Graphics {

    pings = []
    // Every ping we tried to send (including while disconnected), by send timestamp
    attempts = []
    tableHolder = null;
    body = null;
    slowPingThresholdMs = 900
    // A ping with no reply yet is "in flight", not missing, until it's this old
    // (matches CanvasGraph.deathMaxPing)
    pendingGraceMs = 2000
    startUpTime
    started = false

    constructor() {
    }

    /**
     * Redrawing is driven by the ping ticks (see index.js) rather than its own
     * timer, so the table is always drawn at the same point between two pings
     */
    startDrawingIfNot() {

        if (!this.started) {

            this.tableHolder = document.querySelector('#text-table');
            this.body = document.body;
            this.startUpTime = new Date().getTime();

            this.started = true;

        }

    }

    /**
     * Forget all pings and start the stats from now
     */
    reset() {
        this.pings = [];
        this.attempts = [];
        this.startUpTime = new Date().getTime();
    }

    addAttempt(timePingWasSent) {

        this.attempts.push(timePingWasSent)

    }

    addNewPing(timePingWasSent, ping) {

        this.pings.push({timePingWasSent, ping})

    }

    redrawPingGrid() {
        if (document.hidden) {
            // Tab is not visible
            return;
        }

        let now = new Date().getTime();     // Now

        const drawTableStartTime = performance.now();
        let html = this.getTableHtml(now);
        const drawTableTime = performance.now() - drawTableStartTime;

        const drawCanvasTimeStart = performance.now();
        new CanvasGraph(this.pings, this.startUpTime, now).drawCanvasTable();
        const drawCanvasTime = performance.now() - drawCanvasTimeStart;

        html += `<div style="color: ${drawTableTime > 5 ? '#FF0000' : '#e7e7e7'}">${Utils.roundToTwoSignificantFigures(drawTableTime)} milliseconds to draw table</div>`;
        html += `<div style="color: ${drawCanvasTime > 5 ? '#FF0000' : '#e7e7e7'}">${Utils.roundToTwoSignificantFigures(drawCanvasTime)} milliseconds to draw canvas</div>`;

        this.tableHolder.innerHTML = html

    }

    getTableHtml(now) {


        let bands = this.getBands(now);

        // Remove any pings older than 5 minutes
        // this.cleanUpPingsArray(now);

        // If no pings came back in the last 5-seconds (and some should have) change background to red
        if (bands[1] && this.isDead(bands[1])) {
            this.body.style.backgroundColor = 'red';
        } else {
            this.body.style.backgroundColor = '';
        }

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

        // Return
        // {
        //      name: `2 min -> 1 min`,
        //      mean: 100,
        //      median: 120,
        //      min: 50,
        //      max: 150,
        //  }

        // Half-open [start, end) so a ping on a boundary isn't counted in two bands
        const inBand = (timestamp) => timestamp >= start && timestamp < end;

        let pings = this.pings.filter(ping => inBand(ping.timePingWasSent));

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
        const replied = new Set(pings.map(ping => ping.timePingWasSent));
        const attempts = this.attempts.filter(inBand);
        const inFlight = attempts.filter(t => !replied.has(t) && now - t < this.pendingGraceMs).length;
        const expectedPings = attempts.length - inFlight;
        const missingPings = Math.max(0, expectedPings - pings.length);

        const slowPings = pings.filter(ping => ping.ping > this.slowPingThresholdMs).length;

        const percentageUpTime = expectedPings
            ? Math.round((1 - missingPings / expectedPings) * 100 * 1000) / 1000
            : null;

        return {name, mean, median, min, max, slowPings, missingPings, percentageUpTime};
    }

    cleanUpPingsArray(now) {
        // Remove any pings older than 5mins
        let oldestPing = now - (1000 * 60 * 5);

        this.pings = this.pings.filter(ping => ping.timePingWasSent > oldestPing);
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
        bands.push(this.getStats(now, this.startUpTime + 1000, now));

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
    }

    getSlowPingsColStyle(band) {
        if (band.slowPings > 1) {
            return 'outline: 2px solid blue;'
        }
    }

    getMissingColStyle(band) {
        if (band.missingPings > 1) {
            return 'outline: 2px solid blue;'
        }
    }

}