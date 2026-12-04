/**
 * Point at the background graph to see the ping and time under the pointer.
 *
 * The canvas sits behind the page and ignores the pointer (so it never steals
 * clicks), so this listens on the document and maps the pointer onto it.
 * Hovering never redraws the canvas: it moves a line, a dot and a label, finds
 * the ping with a binary search, and does that at most once a frame.
 */
class GraphHover {

    // Look this far (CSS px) either side of the pointer for a ping
    static SNAP_PX = 6

    // No popover until the graph has this many points
    static MIN_POINTS = 5

    graphics
    canvas
    line
    dot
    label
    labelHtml = null
    // Last pointer position (client px), null when not hovering
    pointer = null
    frameRequested = false

    constructor(graphics) {
        this.graphics = graphics;
        this.canvas = document.querySelector('#canvas-background-graph');

        this.line = this.makeElement('graph-hover-line');
        this.dot = this.makeElement('graph-hover-dot');
        this.label = this.makeElement('graph-hover-label');

        document.addEventListener('pointermove', (event) => this.onPointer(event), {passive: true});
        document.addEventListener('pointerdown', (event) => this.onPointer(event), {passive: true});
        document.documentElement.addEventListener('pointerleave', () => this.hide());
        window.addEventListener('blur', () => this.hide());
    }

    makeElement(className) {
        const element = document.createElement('div');
        element.className = className;
        element.hidden = true;
        document.body.appendChild(element);
        return element;
    }

    onPointer(event) {
        // Over the tables, buttons, etc. the popover would just be in the way
        if (event.target.closest?.('table, button, form, p, a')) {
            this.hide();
            return;
        }

        this.pointer = {x: event.clientX, y: event.clientY};

        if (!this.frameRequested) {
            this.frameRequested = true;
            requestAnimationFrame(() => {
                this.frameRequested = false;
                this.refresh();
            });
        }
    }

    hide() {
        this.pointer = null;
        this.hideElements();
    }

    hideElements() {
        this.line.hidden = true;
        this.dot.hidden = true;
        this.label.hidden = true;
    }

    /**
     * Update for the current pointer. Graphics also calls this after each
     * redraw, since the graph slides along under a still pointer.
     */
    refresh() {
        const scale = this.graphics.graphScale;
        if (!this.pointer || !scale || !this.canvas) {
            return;
        }

        const rect = this.canvas.getBoundingClientRect();
        const x = this.pointer.x - rect.left;
        const y = this.pointer.y - rect.top;

        // Too few points (just opened, or the stats just reset) and the popover looks odd.
        // Keep the pointer, so it appears with the 5th point if the mouse is already there.
        if (this.graphics.pings.length < GraphHover.MIN_POINTS) {
            this.hideElements();
            return;
        }

        if (!rect.width || x < 0 || x > rect.width || y < 0 || y > rect.height) {
            this.hideElements();
            return;
        }

        // Same mapping as CanvasGraph: now on the left, older to the right
        const {minX, maxX, now} = scale;
        const msPerPx = (maxX - minX) / rect.width;
        const xOf = (t) => (maxX - t) / msPerPx;
        const yOf = (ping) => {
            const clamped = Math.min(Math.max(ping, CanvasGraph.MIN_Y), CanvasGraph.MAX_Y);
            return rect.height - (clamped - CanvasGraph.MIN_Y) / (CanvasGraph.MAX_Y - CanvasGraph.MIN_Y) * rect.height;
        };
        const time = maxX - x * msPerPx;

        // At least 1s either side, so zoomed right in there's always a ping to snap to
        const snapMs = Math.max(GraphHover.SNAP_PX * msPerPx, 1000);
        const ping = this.nearestPing(time, snapMs, x, y, xOf, yOf);

        if (ping) {
            const slow = ping.ping > CanvasGraph.MAX_Y ? ' <span class="graph-hover-note">(off the chart)</span>' : '';
            this.show(xOf(ping.timePingWasSent), rect, yOf(ping.ping),
                `<b>${ping.ping} ms</b>${slow}<br>${GraphHover.when(ping.timePingWasSent, now)}`);
            return;
        }

        const asleep = this.graphics.outageLog.asleep.find(a => a.from <= time && time <= a.to);
        if (asleep) {
            this.show(x, rect, null,
                `<b>Page asleep</b> <span class="graph-hover-note">(not measured)</span><br>` +
                `${new Date(asleep.from).toLocaleTimeString()} &ndash; ${new Date(asleep.to).toLocaleTimeString()}`);
            return;
        }

        const unanswered = this.nearestUnanswered(time, snapMs, now);
        if (unanswered !== null) {
            this.show(xOf(unanswered), rect, null, `<b>No reply</b><br>${GraphHover.when(unanswered, now)}`);
            return;
        }

        this.hideElements();
    }

    /**
     * The ping within snapMs of `time` that's drawn closest to the pointer,
     * so pointing at a spike picks the spike
     */
    nearestPing(time, snapMs, x, y, xOf, yOf) {
        const pings = this.graphics.pings;
        let best = null;
        let bestDistance = Infinity;

        for (
            let i = Utils.lowerBound(pings, time - snapMs, ping => ping.timePingWasSent);
            i < pings.length && pings[i].timePingWasSent <= time + snapMs;
            i++
        ) {
            const dx = xOf(pings[i].timePingWasSent) - x;
            const dy = yOf(pings[i].ping) - y;
            const distance = dx * dx + dy * dy;
            if (distance < bestDistance) {
                best = pings[i];
                bestDistance = distance;
            }
        }

        return best;
    }

    /**
     * The attempt nearest `time` that never got a reply (and is too old to still get one)
     */
    nearestUnanswered(time, snapMs, now) {
        const {attempts, replied, pendingGraceMs} = this.graphics;
        let best = null;

        for (
            let i = Utils.lowerBound(attempts, time - snapMs);
            i < attempts.length && attempts[i] <= time + snapMs;
            i++
        ) {
            const t = attempts[i];
            if (!replied.has(t) && now - t >= pendingGraceMs && (best === null || Math.abs(t - time) < Math.abs(best - time))) {
                best = t;
            }
        }

        return best;
    }

    /**
     * Put the line at graph x `x`, the dot at graph y `y` (none if null), and the label by the pointer
     */
    show(x, rect, y, html) {
        const left = rect.left + x;

        this.line.style.height = `${rect.height}px`;
        this.line.style.transform = `translate(${left}px, ${rect.top}px)`;
        this.line.hidden = false;

        if (y === null) {
            this.dot.hidden = true;
        } else {
            this.dot.style.transform = `translate(${left}px, ${rect.top + y}px)`;
            this.dot.hidden = false;
        }

        if (this.labelHtml !== html) {
            this.labelHtml = html;
            this.label.innerHTML = html;
        }
        this.label.hidden = false;

        // Beside the pointer, flipped to the other side near the right/bottom edges
        const gap = 14;
        let labelX = this.pointer.x + gap;
        let labelY = this.pointer.y + gap;
        if (labelX + this.label.offsetWidth > window.innerWidth) {
            labelX = this.pointer.x - gap - this.label.offsetWidth;
        }
        if (labelY + this.label.offsetHeight > window.innerHeight) {
            labelY = this.pointer.y - gap - this.label.offsetHeight;
        }
        this.label.style.transform = `translate(${labelX}px, ${labelY}px)`;
    }

    static when(t, now) {
        const ago = Utils.prettySeconds(now, t);
        return `${new Date(t).toLocaleTimeString()} <span class="graph-hover-note">(${ago === 'now' ? 'now' : ago + ' ago'})</span>`;
    }
}
