const redis = require('redis');
const logger = require('./log');

const MAX_RETRY_DELAY_MS = 5000;
const LOG_EVERY_MS = 60 * 1000;

/**
 * How long to wait before the next attempt to reconnect: longer each time, up to 5 seconds,
 * and never giving up, so the process outlives a Redis restart.
 * @param {number} attempt counted from 1
 */
function retryDelay(attempt) {
    return Math.min(attempt * 500, MAX_RETRY_DELAY_MS);
}

/**
 * A connected redis client that keeps trying to reconnect however long Redis is away, logging
 * the outage once a minute rather than on every attempt. Commands sent while it is away wait
 * until it is back. `isReady` says whether it is connected now.
 * @param {string} url
 * @param {string} name what the client is for, in the log
 */
function createRedisClient(url, name) {
    let downSince;
    let lastLogged = 0;

    const client = redis.createClient({
        url,
        // RESP3, the client's default, needs Redis 6 or later; with RESP2 the client sends only
        // commands any Redis version has (CLIENT SETINFO too, whose errors it ignores)
        RESP: 2,
        // Redis Enterprise's maintenance notices (RESP3 only): the client would ask for them on
        // each connection
        maintNotifications: 'disabled',
        socket: {
            // a connection attempt that hangs is given up after this, and tried again
            connectTimeout: 10000,
            // retries counts from 0; returning a number (never false or an error) never gives up
            reconnectStrategy: (retries) => retryDelay(retries + 1)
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

    // without a listener an 'error' event would end the process; each failed connection
    // attempt, and each lost connection, is reported as one
    client.on('error', noteOutage);

    client.on('ready', () => {
        if (downSince) {
            const seconds = Math.round((Date.now() - downSince) / 1000);
            logger.info(`Redis (${name}) connection restored after ${seconds}s`);
            downSince = undefined;
            lastLogged = 0;
        }
    });

    // resolves once connected, however long that takes: the reconnect strategy never gives up
    client.connect().catch((err) => logger.error(`Redis (${name}) stopped connecting`, err));

    return client;
}

/**
 * Subscribes to channels, and calls onSubscribed once they are subscribed and again after each
 * reconnection, when the client has subscribed again (it does so before it is ready).
 * @param {import('redis').RedisClientType} client a client from createRedisClient, kept for this
 * @param {string[]} channels
 * @param {(message: string, channel: string) => void} onMessage
 * @param {() => void} onSubscribed
 */
function subscribe(client, channels, onMessage, onSubscribed) {
    // the first connection's 'ready' can come before or after the subscription is confirmed, so
    // only the subscription counts for it; each later 'ready' is a reconnection
    let connections = client.isReady ? 1 : 0;
    client.on('ready', () => {
        connections++;
        if (connections > 1) {
            onSubscribed();
        }
    });

    client
        .subscribe(channels, onMessage)
        .then(onSubscribed)
        .catch((err) => logger.error(`Could not subscribe to ${channels.join(', ')}`, err));
}

module.exports = { createRedisClient, retryDelay, subscribe };
