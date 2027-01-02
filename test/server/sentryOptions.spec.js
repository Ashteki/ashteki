const Sentry = require('@sentry/node');
const sentryOptions = require('../../server/sentryOptions');

describe('sentryOptions', function () {
    it('makes each event say which process it is from', async function () {
        const configService = { getValue: () => 'http://key@127.0.0.1:9/1' };
        const options = sentryOptions(configService, 'gamenode', 'node1');
        const scope = new Sentry.Scope();
        scope.update(options.initialScope);

        expect(options.dsn).toBeTruthy();
        expect(options.release).toBeTruthy();
        expect(options.serverName).toBe('node1');
        expect(scope.getScopeData().tags).toEqual({ process: 'gamenode' });
    });
});
