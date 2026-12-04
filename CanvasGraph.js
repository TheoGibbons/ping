class CanvasGraph {

    deathMaxPing = 2000
    SECOND = 1000;

    // Y scale is locked to 0-1500ms so one 30s ping doesn't squash everything else
    // (GraphHover uses these too)
    static MIN_Y = 0;
    static MAX_Y = 1500;
    MINUTE = 60 * 1000;

    pings;
    // Times the page was asleep (see OutageLog.asleep) that overlap the graph
    asleep;
    minX;
    maxX;
    now;

    constructor(pings, startUpTime, now, asleep = []) {


        // X scale (now -> max(now-1hr, startUpTime))
        const minX = Math.max(now - (1000 * 60 * 60), startUpTime);
        const maxX = now;

        // pings arrive sorted by timePingWasSent (see Graphics), so just cut out
        // the X range with a binary search instead of filtering + sorting it all
        this.pings = pings.slice(
            Utils.lowerBound(pings, minX, ping => ping.timePingWasSent),
            Utils.lowerBound(pings, maxX + 1, ping => ping.timePingWasSent),
        );

        this.asleep = asleep.filter(a => a.to > minX && a.from < maxX);

        this.now = now;
        this.minX = minX
        this.maxX = maxX
    }

    /**
     * Plot this.pings on canvas-table
     * On the X axis we have the time that the ping was sent
     * On the Y axis we have the ping time
     */
    drawCanvasTable() {

        if (!this.pings.length) {
            // No pings, so don't draw anything
            return;
        }

        const canvas = document.querySelector('#canvas-background-graph');
        const ctx = canvas.getContext('2d');

        // Draw at device resolution so it's sharp on phones / retina, but keep
        // all the maths below in CSS pixels
        const dpr = window.devicePixelRatio || 1;
        const width = canvas.offsetWidth;
        const height = canvas.offsetHeight;
        const pixelWidth = Math.round(width * dpr);
        const pixelHeight = Math.round(height * dpr);

        // Setting canvas.width/height reallocates the bitmap (slow), so only do it
        // when the size actually changes. Otherwise the clearRect below is enough.
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
            canvas.width = pixelWidth;
            canvas.height = pixelHeight;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);


        const minY = CanvasGraph.MIN_Y;
        const maxY = CanvasGraph.MAX_Y;

        // Clear canvas
        ctx.clearRect(0, 0, width, height);

        // Draw deaths
        this.drawDeaths({ctx, minY, maxY, width, height});

        // Draw pings
        this.drawPings({ctx, minY, maxY, width, height});

        // Draw horizontal lines at 900ms, 350ms and 200ms
        this.drawHorizontalLines({ctx, minY, maxY, width, height});

        // Add text scale on the right
        this.drawYScale({ctx, minY, maxY, width, height});

        // Add text scale on the bottom
        this.drawXScale({ctx, minY, maxY, width, height});

    }

    /**
     * Returns a number between outputScaleMin and outputScaleMax
     * based on where inputScaleValue is between inputScaleMin and inputScaleMax
     *
     * @example
     * console.log(percentBetween(0, 50, 100, 0, 10)) // 5
     * console.log(percentBetween(0, 50, 100, 10, 0)) // 5
     * console.log(percentBetween(0, 50, 100, 0, 100)) // 50
     * console.log(percentBetween(100, 500, 900, 2000, 0)) // 1000
     * console.log(percentBetween(100, 500, 900, 2000, 1000)) // 1500
     *
     * @param inputScaleMin
     * @param inputScaleValue
     * @param inputScaleMax
     * @param outputScaleMax
     * @param outputScaleMin
     * @returns {number}
     */
    percentBetween(inputScaleMin, inputScaleValue, inputScaleMax, outputScaleMax, outputScaleMin = 0) {
        return (inputScaleValue - inputScaleMin) / (inputScaleMax - inputScaleMin) * (outputScaleMax - outputScaleMin) + outputScaleMin;
    }

    drawPings({ctx, minY, maxY, width, height}) {

        ctx.beginPath();
        ctx.strokeStyle = '#FFF';
        ctx.lineWidth = 1;

        // Don't join two pings across a sleep: nothing was measured in between
        let asleepIndex = 0;
        let previous = null;

        // We now sort in the constructor, so there is no need to do it here
        for (let ping of this.pings) {
            // for (let ping of this.pings.sort((a, b) => a.timePingWasSent - b.timePingWasSent)) {

            // We actually filter out pings that are too old in the constructor, so there is no need to do it here
            // if (ping.timePingWasSent < this.minX) {
            //     // This ping is too old
            //     continue;
            // }

            // x = time since ping was sent between (now is on the left through to this.maxX)
            const x = width - this.percentBetween(this.minX, ping.timePingWasSent, this.maxX, width);

            // y = ping time in ms (0 is at the bottom through to max ping in the array
            const y = height - this.percentBetween(minY, ping.ping, maxY, height);

            let sleptSincePrevious = false;
            while (asleepIndex < this.asleep.length && this.asleep[asleepIndex].from < ping.timePingWasSent) {
                if (previous !== null && this.asleep[asleepIndex].from >= previous) {
                    sleptSincePrevious = true;
                }
                asleepIndex++;
            }

            if (sleptSincePrevious) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
            previous = ping.timePingWasSent;
        }

        ctx.stroke();
    }

    /**
     * Add the text scale on the right
     */
    drawYScale({ctx, minY, maxY, width, height}) {
        ctx.font = "12px Arial";
        ctx.fillStyle = "#888888";
        ctx.clearRect(width - 40, height - 35, 50, 12);
        ctx.fillText(`${minY}ms`, width - 40, height - 25);
        ctx.clearRect(width - 40, 0, 50, 12);
        ctx.fillText(`${maxY}ms`, width - 40, 10);
    }

    /**
     * Add the text scale on the bottom
     */
    drawXScale({ctx, minY, maxY, width, height}) {
        ctx.font = "12px Arial";
        ctx.fillStyle = "#888888";

        // Draw 'now' on the far left
        ctx.clearRect(width - 50, height - 20, 50, 12);
        ctx.fillText(`${Utils.prettySeconds(this.now, this.minX)}`, width - 50, height - 10);

        // draw '1hr ago'/'1.5 min' on the far right
        ctx.clearRect(10, height - 20, 50, 12);
        ctx.fillText(`${Utils.prettySeconds(this.now, this.maxX)}`, 10, height - 10);

        // Draw `5 min` if we've been going longer than 5 minutes
        // Also `10 min`,` 15 min`, etc if applicable


        const mod =

            // If the entire period is less than 10 seconds
            (this.maxX - this.minX < this.SECOND * 10) ?
                //print labels every 1 seconds
                this.SECOND :

                // If the entire period is less than one minute
                (this.maxX - this.minX < this.MINUTE) ?
                    //print labels every 10 seconds
                    this.SECOND * 10 :

                    // If the entire period is less than 5 minutes
                    (this.maxX - this.minX < this.MINUTE * 5) ?
                        // print labels every 30 minute
                        this.SECOND * 30 :

                        // If the entire period is less than 10 minutes
                        (this.maxX - this.minX < this.MINUTE * 15) ?
                            // print labels every 1 minute
                            this.MINUTE :

                            // print labels every 5 minute
                            this.MINUTE * 5
        ;


        for (let i = this.maxX; i >= this.minX; i -= mod) {
            const x = width - this.percentBetween(this.minX, i, this.maxX, width)
            ctx.clearRect(x, height - 20, 50, 12);
            ctx.fillText(`${Utils.prettySeconds(this.now, i)}`, x, height - 10);
        }
    }

    drawHorizontalLines({ctx, minY, maxY, width, height}) {

        const yHigh = height - this.percentBetween(minY, 900, maxY, height);
        const yMid = height - this.percentBetween(minY, 550, maxY, height);
        const yLow = height - this.percentBetween(minY, 200, maxY, height);

        // Draw a red horizontal line at 900ms
        ctx.beginPath();
        ctx.strokeStyle = '#ff0000';
        ctx.lineWidth = 1;
        ctx.moveTo(0, yHigh);
        ctx.lineTo(width, yHigh);
        ctx.stroke();

        // Draw a blue horizontal line at 350ms
        ctx.beginPath();
        ctx.strokeStyle = '#0000ff';
        ctx.lineWidth = 1;
        ctx.moveTo(0, yMid);
        ctx.lineTo(width, yMid);
        ctx.stroke();

        // Draw a green horizontal line at 200ms
        ctx.beginPath();
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 1;
        ctx.moveTo(0, yLow);
        ctx.lineTo(width, yLow);
        ctx.stroke();
    }

    drawDeaths({ctx, minY, maxY, width, height}) {

        this.drawAsleep({ctx, width, height})

        this.drawSlowPingDeaths({ctx, minY, maxY, width, height})

        this.drawNoPingDeaths({ctx, minY, maxY, width, height})

    }

    /**
     * Grey where the browser had the page asleep: not measured, not an outage
     */
    drawAsleep({ctx, width, height}) {
        ctx.fillStyle = '#666';

        for (const asleep of this.asleep) {
            const xStart = width - this.percentBetween(this.minX, asleep.from, this.maxX, width);
            const xEnd = width - this.percentBetween(this.minX, asleep.to, this.maxX, width);

            ctx.fillRect(xStart, 0, xEnd - xStart, height);
        }
    }

    drawSlowPingDeaths({ctx, minY, maxY, width, height}) {

        for (let ping of this.pings) {

            // We actually filter out pings that are too old in the constructor, so there is no need to do it here
            // if (ping.timePingWasSent < this.minX) {
            //     // This ping is too old
            //     continue;
            // }

            // We actually filter out pings that are too old in the constructor, so there is no need to do it here
            // if (ping.timePingWasSent > this.maxX) {
            //     // This ping is possibly in the future
            //     // This shouldn't be possible
            //     continue;
            // }

            if (ping.ping > this.deathMaxPing) {
                // This ping was longer than 2seconds
                // This would be a death
                // Draw a red rectangle

                // xStart = time ping was sent
                let xStart = parseFloat(ping.timePingWasSent);
                // xEnd = time ping was received
                let xEnd = xStart + parseFloat(ping.ping);

                // Now convert to xCoords
                xStart = width - this.percentBetween(this.minX, xStart, this.maxX, width);
                xEnd = width - this.percentBetween(this.minX, xEnd, this.maxX, width);

                ctx.fillStyle = '#ffc3c3'
                ctx.fillRect(xStart, 0, xEnd - xStart, height);

            }

        }
    }

    drawNoPingDeaths({ctx, minY, maxY, width, height}) {
        ctx.fillStyle = 'orange'

        const pingInRange = new PingInRange(this.pings);

        let asleepIndex = 0;

        // Draw a red rectangle where there was a 2-second period of no pings
        for (
            let i = this.minX;       //
            i < (this.maxX - this.deathMaxPing);     // - this.deathMaxPing because the most recent 2 seconds might not have a ping yet
            i += this.deathMaxPing
        ) {

            const start = i;
            const end = i + this.deathMaxPing;

            // The page slept through (part of) this window: no pings were due, so none are missing
            while (asleepIndex < this.asleep.length && this.asleep[asleepIndex].to <= start) {
                asleepIndex++;
            }
            if (asleepIndex < this.asleep.length && this.asleep[asleepIndex].from < end) {
                continue;
            }

            if (!pingInRange.pingInRange(start, end)) {
                // There was no ping in the last 2 seconds, so draw a rectangle

                // Now convert to xCoords
                const xStart = width - this.percentBetween(this.minX, start, this.maxX, width);
                const xEnd = width - this.percentBetween(this.minX, end, this.maxX, width);

                ctx.fillRect(xStart, 0, xEnd - xStart, height);

            }

        }
    }

}