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
    let connectionInfo;
    const callbackAPI = getCallbackAPI(event);

    try {
        connectionInfo = await callbackAPI
            .getConnection({ConnectionId: event.requestContext.connectionId})
            .promise();
    } catch (e) {
        console.log(e);
    }

    connectionInfo.connectionID = event.requestContext.connectionId;

    const message = 'Use the sendmessage route to send a message. Your info:' +
        JSON.stringify(connectionInfo);

    await sendMessageBackToClient(event, message, callbackAPI);

    return {
        statusCode: 200,
    };
};