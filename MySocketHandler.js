class MySocketHandler {

    options;
    socket;
    reconnectInterval = 1000; // One second
    timeLastMessageReceived = null;

    constructor(options) {

        this.options = options;
        this.connect();

    }

    connect() {

        // Create a WebSocket object and specify the URL of the WebSocket server
        const socket = new WebSocket(this.getUrl());

        // Event handler for when the connection is established
        socket.addEventListener('open', this.options.onOpen);

        // Event handler for incoming messages from the server
        socket.addEventListener('message', (event) => {
            // console.log('Message from server:', event.data);

            this.timeLastMessageReceived = new Date().getTime();

            if (this.options.onMessage) {
                this.options.onMessage(event.data);
            }
        });

        // Event handler for when the connection is closed
        socket.addEventListener('close', (event) => {
            if (event.wasClean) {
                console.log('WebSocket connection closed cleanly');
            } else {
                console.error('WebSocket connection abruptly closed');
            }
            console.log('Close code: ' + event.code + ', reason: ' + event.reason);

            if (this.options.onClose) {
                this.options.onClose();
            }

            if (this.options.autoReconnect) {
                // reconnect after one second
                this.reconnectSoon()
            }

        });

        // Event handler for errors
        socket.addEventListener('error', (event) => {
            console.error('WebSocket error:', event);
        });

        // You can also manually close the connection if needed
        // socket.close();

        // Close connection on page unload
        window.addEventListener('beforeunload', () => {
            socket.close();
        });

        this.socket = socket;

    }

    sendMessage(data) {
        this.socket.send(data);
    }

    getUrl() {
        const jwt = Utils.md5(this.options.apiKey + Utils.getDateAsString(-1));
        return 'wss://jvgr7d3rml.execute-api.ca-central-1.amazonaws.com/production/?t=' + encodeURIComponent(jwt);
    }

    timeSinceLastMessage() {
        if (this.timeLastMessageReceived === null) {
            // No message received yet so return a very large number
            return 999999999999999;
        }

        return new Date().getTime() - this.timeLastMessageReceived;
    }

     reconnectSoon() {
         setTimeout(() => this.connect(), this.reconnectInterval);
    }
}