(() => {

    // Stop pinging (and close the socket) once the tab has been hidden this long.
    // Long enough to keep collecting the 5-minute stats in a background tab, short
    // enough that a forgotten tab doesn't ping AWS all day.
    const PAUSE_WHEN_HIDDEN_AFTER_MS = 10 * 60 * 1000;

    const apiKey = ConnectKey.get();

    if (!apiKey) {
        // No key yet: ConnectKey shows the form, nothing to do until it's saved
        document.querySelector('.toggles').hidden = true;
        return;
    }

    const myGraphics = new Graphics();
    myGraphics.hover = new GraphHover(myGraphics);

    const myHandler = new MySocketHandler({
        apiKey,
        autoReconnect: true,
        onMessage: async (message) => {
            // The server echoes back the timestamp we sent. Anything else (eg
            // {"message":"Too Many Requests"} when throttled) isn't a ping.
            if (!/^\d{13}$/.test(message)) {
                console.warn('Unexpected message from server:', message);
                return;
            }

            const timePingWasSent = Number(message);
            const ping = new Date().getTime() - timePingWasSent;
            console.log('Message from server:', message, ping);

            myGraphics.addNewPing(timePingWasSent, ping);

        },
        onOpen: () => {
            console.log('WebSocket connection is open');
            startPinging();
        },
        onClose: () => {
            // Keep ticking: pings due while disconnected are recorded as attempts and count as missing
            console.log('WebSocket connection is closed');
        }
    });

    let pingingTimerId = null;
    let hiddenTimerId = null;

    /**
     * One tick per second, connected or not
     */
    function tick() {
        if (myHandler.paused) {
            // Deliberately paused (tab hidden a long time): not downtime, so record nothing
            return;
        }

        const timestamp = new Date().getTime();       // ms (1000 ms = 1 second)

        myGraphics.addAttempt(timestamp);

        myHandler.sendMessage(JSON.stringify({
            action: 'sendmessage',
            message: timestamp + ''
        }));

        // Draw half way to the next ping: a healthy reply is back by then, and
        // the bands always line up the same way against the pings (no flicker)
        setTimeout(() => myGraphics.redrawPingGrid(), 500);
    }

    function startPinging() {

        if (pingingTimerId !== null) {
            // Already ticking (this is a reconnect)
            return;
        }

        // When the socket is first opened, we need to start drawing
        myGraphics.startDrawingIfNot()

        // Start sending messages
        pingingTimerId = setInterval(tick, 1000);
        tick();

    }

    let hiddenAt = null;

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            hiddenAt = new Date().getTime();
            hiddenTimerId = setTimeout(() => {
                console.log('Tab hidden for a while - pausing');
                myHandler.pause();
            }, PAUSE_WHEN_HIDDEN_AFTER_MS);
            return;
        }

        clearTimeout(hiddenTimerId);

        // Phones freeze hidden tabs, so the timer above may never have fired: check the time too
        const wasHiddenLong = hiddenAt !== null && new Date().getTime() - hiddenAt >= PAUSE_WHEN_HIDDEN_AFTER_MS;
        hiddenAt = null;

        if (myHandler.paused || wasHiddenLong) {
            console.log('Tab visible again after a long time - resuming with fresh stats');
            // The hidden gap isn't real downtime, so start the stats again
            myGraphics.reset();
            myHandler.resume();
        }
    });

})();
