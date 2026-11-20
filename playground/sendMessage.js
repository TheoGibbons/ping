// Copy of the inline code in cloudformation.yaml (EchoFunction) - keep in sync
exports.handler = async (event) => {
    let message = '';
    try {
        message = String(JSON.parse(event.body).message ?? '');
    } catch (e) {
        // Ignore malformed bodies
    }
    // Only ever echo a short timestamp
    return {statusCode: 200, body: message.slice(0, 20)};
};
