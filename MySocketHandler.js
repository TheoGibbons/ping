class MySocketHandler {

    // From the CloudFormation stack output "WebSocketUrl"
    static URL = 'wss://ucwtc183fl.execute-api.ca-central-1.amazonaws.com/production';

    // Reconnect quickly after a drop, backing off (doubling) to at most once a second
    static RECONNECT_MIN_MS = 100;
    static RECONNECT_MAX_MS = 1000;

    options;
    socket = null;
    paused = false;
    reconnectInterval = MySocketHandler.RECONNECT_MIN_MS;
    reconnectTimerId = null;
    timeLastMessageReceived = null;

    constructor(options) {

        this.options = options;

        // Close connection on page unload
        window.addEventListener('beforeunload', () => this.socket?.close());

        this.connect();

    }

    connect() {

        // Create a WebSocket object and specify the URL of the WebSocket server
        const socket = new WebSocket(this.getUrl());

        // Event handler for when the connection is established
        socket.addEventListener('open', () => {
            this.reconnectInterval = MySocketHandler.RECONNECT_MIN_MS;
            this.options.onOpen?.();
        });

        // Event handler for incoming messages from the server
        socket.addEventListener('message', (event) => {
            this.timeLastMessageReceived = new Date().getTime();
            this.options.onMessage?.(event.data);
        });

        // Event handler for when the connection is closed
        socket.addEventListener('close', (event) => {
            if (event.wasClean) {
                console.log('WebSocket connection closed cleanly');
            } else {
                console.error('WebSocket connection abruptly closed');
            }
            console.log('Close code: ' + event.code + ', reason: ' + event.reason);

            this.options.onClose?.();

            if (this.options.autoReconnect && !this.paused && this.socket === socket) {
                this.reconnectSoon();
            }
        });

        // Event handler for errors
        socket.addEventListener('error', (event) => {
            console.error('WebSocket error:', event);
        });

        this.socket = socket;

    }

    sendMessage(data) {
        if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(data);
        }
    }

    /**
     * Close the socket and stop reconnecting (eg the tab has been hidden for a while)
     */
    pause() {
        this.paused = true;
        clearTimeout(this.reconnectTimerId);
        this.socket?.close();
    }

    resume() {
        if (!this.paused) {
            return;
        }
        this.paused = false;
        this.reconnectInterval = MySocketHandler.RECONNECT_MIN_MS;
        this.connect();
    }

    getUrl() {
        const token = Utils.md5(this.options.apiKey + Utils.getDateAsString(0));
        return MySocketHandler.URL + '?t=' + encodeURIComponent(token);
    }

    timeSinceLastMessage() {
        if (this.timeLastMessageReceived === null) {
            // No message received yet so return a very large number
            return 999999999999999;
        }

        return new Date().getTime() - this.timeLastMessageReceived;
    }

    reconnectSoon() {
        clearTimeout(this.reconnectTimerId);
        this.reconnectTimerId = setTimeout(() => this.connect(), this.reconnectInterval);
        this.reconnectInterval = Math.min(this.reconnectInterval * 2, MySocketHandler.RECONNECT_MAX_MS);
    }
}
