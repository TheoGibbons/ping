(() => {

    // Pinging carries on while the tab is hidden (to monitor in the background):
    // close the tab to stop. The API's stage throttle caps the cost.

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

    let ticking = false;

    /**
     * One tick per second, connected or not
     */
    function tick() {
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

        if (ticking) {
            // Already ticking (this is a reconnect)
            return;
        }
        ticking = true;

        // When the socket is first opened, we need to start drawing
        myGraphics.startDrawingIfNot()

        // Start sending messages
        everySecond(tick);
        tick();

    }

    /**
     * Call `callback` once a second from a Web Worker. Once a tab has been hidden
     * a few minutes, Chrome/Edge only run the page's own repeating timers once a
     * minute, but leave a worker's alone, so this keeps pinging every second in
     * the background. Falls back to the page's own timer if there's no worker.
     */
    function everySecond(callback) {
        let worker;
        try {
            const source = 'setInterval(() => postMessage(0), 1000);';
            worker = new Worker(URL.createObjectURL(new Blob([source], {type: 'text/javascript'})));
        } catch (error) {
            console.warn('No Web Worker: ticking on the page instead (slowed when hidden)', error);
            setInterval(callback, 1000);
            return;
        }

        let workerTicked = false;
        worker.onmessage = () => {
            workerTicked = true;
            callback();
        };
        worker.onerror = (error) => {
            if (!workerTicked) {
                console.warn('Web Worker failed: ticking on the page instead (slowed when hidden)', error);
                worker.terminate();
                setInterval(callback, 1000);
            }
        };
    }

})();
