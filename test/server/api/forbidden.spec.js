const banlist = require('../../../server/api/banlist');
const user = require('../../../server/api/user');

// Registers an API module's routes on a fake server, keyed by 'METHOD path'.
function routesOf(apiModule) {
    const routes = {};
    const server = {};
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
        server[method] = (path, ...handlers) =>
            (routes[`${method.toUpperCase()} ${path}`] = handlers[handlers.length - 1]);
    }
    apiModule.init(server, { deckService: {} });

    return routes;
}

describe('admin routes refused for lack of permission', function () {
    const guarded = [
        [banlist, 'GET /api/banlist'],
        [banlist, 'POST /api/banlist'],
        [user, 'GET /api/user/:username'],
        [user, 'PUT /api/user/:username'],
        [user, 'POST /api/user/:username/verifyDecks'],
        [user, 'GET /api/user/:username/alts/'],
        [user, 'GET /api/user/:username/decks']
    ];

    for (const [apiModule, route] of guarded) {
        it(`${route} replies 403 instead of leaving the request open`, async function () {
            const res = jasmine.createSpyObj('res', ['send', 'status']);
            res.status.and.returnValue(res);
            const req = { user: { permissions: {} }, params: { username: 'someone' }, query: {} };

            await routesOf(apiModule)[route](req, res, jasmine.createSpy('next'));

            expect(res.status).toHaveBeenCalledWith(403);
            expect(res.send).toHaveBeenCalledTimes(1);
        });
    }
});
