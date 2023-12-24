(() => {

    const myGraphics = new Graphics();

    const myHandler = new MySocketHandler({
        apiKey: '3%&cpzp7WlZl$MST%Q#7pmdq%',
        autoReconnect: true,
        onMessage: async (message) => {
            const ping = new Date().getTime() - message;
            console.log('Message from server:', message, ping);

            myGraphics.addNewPing(message, ping);

        },
        onOpen: () => {
            console.log('WebSocket connection is open');
            startPinging();
        },
        onClose: () => {
            console.log('WebSocket connection is closed');
            stopPinging();
        }
    });

    let pingingTimerId = null;

    function sendMessage() {
        const timestamp = new Date().getTime() + '';       // ms (1000 ms = 1 second)

        myHandler.sendMessage(JSON.stringify({
            action: 'sendmessage',
            message: timestamp
        }));
    }

    function startPinging() {

        stopPinging();

        // When the socket is first opened, we need to start drawing
        myGraphics.startDrawingIfNot()

        // Start sending messages
        pingingTimerId = setInterval(sendMessage, 1000);
        sendMessage();

    }

    function stopPinging() {
        clearInterval(pingingTimerId);
    }

})();
