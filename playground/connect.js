// Copy of the inline code in cloudformation.yaml (ConnectFunction) - keep in sync
const crypto = require('crypto');

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

/** UTC date as YYYY-MM-DD, offset by `days` */
function utcDate(days) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
}

exports.handler = async (event) => {
    const key = process.env.CONNECT_KEY;
    const token = event.queryStringParameters && event.queryStringParameters.t;

    if (!key || !token) {
        return {statusCode: 401};
    }

    // Accept yesterday, today and tomorrow to allow for clock/timezone skew
    const valid = [-1, 0, 1].some((days) => md5(key + utcDate(days)) === token);

    return {statusCode: valid ? 200 : 403};
};
