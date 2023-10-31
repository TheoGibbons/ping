const AWS = require('aws-sdk');
const crypto = require('crypto');

/**
 * md5 a string
 */
function md5(string) {
    return crypto.createHash('md5').update(string).digest('hex');
}

/**
 * Get the current date as a string
 * @param {number} increment - The number of days to increment the date by
 * @returns {string} The date as a string EG 2020-01-01
 */
function getDateAsString(increment) {
    const date = new Date();
    if (increment) {
        date.setDate(date.getDate() + increment);
    }
    return date.toISOString().split('T')[0];
}


exports.handler = async function (event, context) {
    try {
        // Extract the token from the query string
        const token = event.queryStringParameters && event.queryStringParameters.t;

        if (!token) {
            // Handle the case where the token is missing or not provided
            return {
                statusCode: 400, // Bad Request
                body: JSON.stringify({message: 'Token missing in query string'}),
            };
        }

        // API Key
        const key = '3%&cpzp7WlZl$MST%Q#7pmdq%';

        // Valid tokens are the API key concatenated with the current date, the previous date and the next date
        // Then md5 hashed
        const validTokens = [
            md5(key + getDateAsString(-1)),
            md5(key + getDateAsString(0)),
            md5(key + getDateAsString(1)),
        ];

        // Check if the token is valid
        if (!validTokens.includes(token)) {
            // Handle the case where the token is invalid
            return {
                statusCode: 403, // Forbidden
                body: JSON.stringify({message: 'Invalid token'}),
            };
        }

        return {
            statusCode: 200,
        };
    } catch (err) {
        return {
            statusCode: 500,
        };
    }
};