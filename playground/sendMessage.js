const AWS = require('aws-sdk');

function sendMessageBackToClient(event, message, callbackAPI = null) {

    callbackAPI = callbackAPI || getCallbackAPI(event);

    return callbackAPI
        .postToConnection({ConnectionId: event.requestContext.connectionId, Data: message})
        .promise();

}

function getCallbackAPI(event) {
    return new AWS.ApiGatewayManagementApi({
        apiVersion: '2018-11-29',
        endpoint:
            event.requestContext.domainName + '/' + event.requestContext.stage,
    });
}

exports.handler = async function (event, context) {
    try {

        const message = JSON.parse(event.body).message;

        await sendMessageBackToClient(event, message);

    } catch (e) {
        console.error("sendMessage error", e.message, e, event);
        return {
            statusCode: 500,
        };
    }

    return {statusCode: 200};
};