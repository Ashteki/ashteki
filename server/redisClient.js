const redis = require('redis');
const logger = require('./log');

const MAX_RETRY_DELAY_MS = 5000;
const LOG_EVERY_MS = 60 * 1000;

/**
 * How long to wait before the next attempt to reconnect: longer each time, up to 5 seconds,
 * and never giving up, so the process outlives a Redis restart.
 */
function retryDelay(attempt) {
    return Math.min(attempt * 500, MAX_RETRY_DELAY_MS);
}

/**
 * A redis (v3) client that keeps trying to reconnect however long Redis is away, logging the
 * outage once a minute rather than on every attempt.
 * @param {string} url
 * @param {string} name what the client is for, in the log
 */
function createRedisClient(url, name) {
    let client;
    let downSince;
    let lastLogged = 0;

    client = redis.createClient(url, {
        // a connection attempt that hangs is given up after this, and tried again
        connect_timeout: 10000,
        retry_strategy: (options) => {
            // the library also gives up once its total time retrying passes connect_timeout:
            // keep that total at zero so it never does
            client.retry_totaltime = 0;
            return retryDelay(options.attempt);
        }
    });

    const noteOutage = (err) => {
        const now = Date.now();
        if (!downSince) {
            downSince = now;
        }

        if (now - lastLogged >= LOG_EVERY_MS) {
            lastLogged = now;
            const seconds = Math.round((now - downSince) / 1000);
            const reason = err ? `: ${err.message}` : '';
            logger.error(
                `Redis (${name}) unavailable${seconds ? ` for ${seconds}s` : ''}, retrying${reason}`
            );
        }
    };

    // without a listener an 'error' event would end the process; with a retry_strategy the
    // library reports failed connection attempts as 'reconnecting' rather than as errors
    client.on('error', noteOutage);
    client.on('reconnecting', (params) => noteOutage(params && params.error));

    client.on('ready', () => {
        if (downSince) {
            const seconds = Math.round((Date.now() - downSince) / 1000);
            logger.info(`Redis (${name}) connection restored after ${seconds}s`);
            downSince = undefined;
            lastLogged = 0;
        }
    });

    return client;
}

module.exports = { createRedisClient, retryDelay };
