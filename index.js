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

function startPinging() {
    pingingTimerId = setInterval(() => {

        const tiemstamp = new Date().getTime() + '';       // ms (1000 ms = 1 second)

        myHandler.sendMessage(JSON.stringify({
            action: 'sendmessage',
            message: tiemstamp
        }));

    }, 1000);
}

function stopPinging() {
    clearInterval(pingingTimerId);
}

//
// function sendMessage() {
//     setInterval(() => {
//
//         const tiemstamp = new Date().getTime() + '';       // ms (1000 ms = 1 second)
//
//         myHandler.sendMessage(JSON.stringify({
//             action: 'sendmessage',
//             message: tiemstamp
//         }));
//
//     }, 1000);
// }