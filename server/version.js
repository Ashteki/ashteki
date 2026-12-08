const { execSync } = require('child_process');

/**
 * The build version: the VERSION environment variable if set, otherwise the short hash of the
 * git commit the code is running from. Empty when neither is available (no .git directory).
 * vite.config.mjs embeds the same value in the client bundle, so the lobby can tell when a
 * client was built from a different commit.
 */
function getVersion() {
    if (process.env.VERSION) {
        return process.env.VERSION;
    }

    try {
        return execSync('git rev-parse --short HEAD', {
            cwd: __dirname,
            stdio: ['ignore', 'pipe', 'ignore']
        })
            .toString()
            .trim();
    } catch {
        return '';
    }
}

/**
 * A client is out of date when both versions are known and they differ.
 * An unknown version on either side skips the check rather than nagging every client.
 */
function isClientOutOfDate(serverVersion, clientVersion) {
    return !!serverVersion && !!clientVersion && serverVersion !== clientVersion;
}

module.exports = {
    version: getVersion(),
    isClientOutOfDate
};
