class Graphics {

    pings = []
    canvas = null;
    body = null;
    slowPingThresholdMs = 900

    constructor() {
        // Redraw the ping grid every second
        setInterval(this.redrawPingGrid.bind(this), 1000);

        this.canvas = document.querySelector('#canvas');
        this.body = document.body;
        this.startUpTime = new Date().getTime();
    }

    addNewPing(timePingWasSent, ping) {

        this.pings.push({timePingWasSent, ping})

    }

    redrawPingGrid() {
        if (document.hidden) {
            // Tab is not visible
            return;
        }

        const drawStartTime = performance.now();
        let now = new Date().getTime();     // Now
        let bands = this.getBands(now);

        // Remove any pings older than 5mins
        this.cleanUpPingsArray(now);

        // If there were no requests in the last 5 seconds change background to red
        if (bands[1]?.min === null) {
            this.body.style.backgroundColor = 'red';
        } else {
            this.body.style.backgroundColor = '';
        }

        let html = '';

        for (let band of bands) {
            html += `<tr style="${this.getRowStyle(band)}">
                <td>${band.name}</td>
                <td>${band.mean}</td>
                <td>${band.median}</td>
                <td>${band.min}</td>
                <td>${band.max}</td>
                <td style="${this.getSlowPingsColStyle(band)}">${band.slowPings}</td>
                <td style="${this.getMissingColStyle(band)}">${band.missingPings}</td>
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
                        <th title="Number of pings that tooke longer than ${this.slowPingThresholdMs}ms">Slow Pings</th>
                        <th title="In 30seconds there sould be 30 pings. This is a count of how many pings are missing">Missing</th>
                    </tr>
                </thead>
                <tbody>
                    ${html}
                </tbody>
            </table>
        `;

        html += `<span style="color: #e7e7e7">${performance.now() - drawStartTime} milliseconds to draw</span>`;

        canvas.innerHTML = html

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

        let pings = this.pings.filter(ping => ping.timePingWasSent >= start && ping.timePingWasSent <= end);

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
        const startPretty = this.prettySeconds(now, start);
        const endPretty = this.prettySeconds(now, end);
        let name = `${startPretty} -> ${endPretty}`;

        // Calculate missing pings
        const missingPings = Math.round((end - start) / 1000) - pings.length;

        const slowPings = pings.filter(ping => ping.ping > this.slowPingThresholdMs).length;

        return {name, mean, median, min, max, slowPings, missingPings};
    }

    cleanUpPingsArray(now) {
        // Remove any pings older than 5mins
        let oldestPing = now - (1000 * 60 * 5);

        this.pings = this.pings.filter(ping => ping.timePingWasSent > oldestPing);
    }

    prettySeconds(now, then) {

        const diff = Math.round(now - then)

        if (diff === 0) {
            return 'now'
        }

        let $return = diff > (1000 * 58) ?
            `${(diff / 1000 / 60).toFixed(1).replace(/[0.]+$/, '')} min` :
            `${Math.round(diff / 1000)} sec`

        // $return += `${now} ${then} [${diff}]`

        return $return;
    }

    getBands(now) {

        let bands = [];

        for (
            let start = now - (1000 * 60 * 5),      // 5 mins ago
                end;
            start < now;
            start = end
        ) {
            end = start + 1000 * 30

            bands.push(this.getStats(now, start, end));
        }

        // Add 1 sec ago and 5 secs ago
        bands.push(this.getStats(now, now - 15000, now - 5000));             // last 15 seconds
        bands.push(this.getStats(now, now - 5000, now - 1000));             // last 5 seconds
        bands.push(this.getStats(now, now - 1000, now));             // last second

        // filter
        bands = bands.filter(band => band !== null);

        bands.reverse()

        return bands;
    }

    getRowStyle(band) {
        if (band.max === null) {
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