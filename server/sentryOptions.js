const { version } = require('./version');

/**
 * What the lobby, the game nodes and a node's freeze watchdog start Sentry with, so that each
 * error says which process it came from.
 * @param {import("./services/ConfigService")} configService
 * @param {'lobby' | 'gamenode'} processType - searchable in Sentry as the tag `process`
 * @param {string} name - this process's own name, as there are several nodes (`server_name`)
 */
function sentryOptions(configService, processType, name) {
    return {
        dsn: process.env.SENTRY_DSN || configService.getValue('sentryDsn'),
        release: version || 'Local build',
        serverName: name,
        initialScope: { tags: { process: processType } }
    };
}

module.exports = sentryOptions;
