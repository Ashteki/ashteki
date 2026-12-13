const { promisify } = require('util');

const account = require('../../../server/api/account');

const nextTick = promisify(setImmediate);

// Registers the account routes on a fake server and returns the refresh token handler.
function tokenRoute(userService) {
    const routes = {};
    const register = (path, ...handlers) => (routes[path] = handlers[handlers.length - 1]);
    account.init(
        { get: register, post: register, put: register, delete: register },
        {
            userService,
            configService: { getValue: () => 'mongodb://127.0.0.1:1/unused' }
        }
    );

    return routes['/api/account/token'];
}

async function callToken(userService, body) {
    const res = {
        send: jasmine.createSpy('send')
    };
    const next = jasmine.createSpy('next');

    tokenRoute(userService)({ body }, res, next);
    // The route is async: let it finish.
    await nextTick();

    return { res, next };
}

describe('POST /api/account/token', function () {
    it('answers once and stops when there is no token', async function () {
        const { res, next } = await callToken({}, {});

        expect(res.send).toHaveBeenCalledOnceWith({
            success: false,
            message: 'Refresh token must be specified'
        });
        expect(next).not.toHaveBeenCalled();
    });

    it('answers once and stops when the token is for an unknown user', async function () {
        const userService = { getUserById: async () => null };

        const { res, next } = await callToken(userService, {
            token: { id: 'token1', userId: 'someone-from-another-server' }
        });

        expect(res.send).toHaveBeenCalledOnceWith({
            success: false,
            message: 'Invalid refresh token'
        });
        expect(next).not.toHaveBeenCalled();
    });
});
