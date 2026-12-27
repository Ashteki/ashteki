const user = require('../../../server/api/user');
const AshesDeckService = require('../../../server/services/AshesDeckService');

// Registers the user routes on a fake server and returns the user decks handler.
function userDecksRoute(deckService) {
    const routes = {};
    const register = (path, ...handlers) => (routes[path] = handlers[handlers.length - 1]);
    user.init(
        { get: register, post: register, put: register, patch: register, delete: register },
        { deckService }
    );

    return routes['/api/user/:username/decks'];
}

async function callUserDecks(deckService, req) {
    const res = jasmine.createSpyObj('res', ['send', 'status']);
    res.status.and.returnValue(res);
    const next = jasmine.createSpy('next');

    await userDecksRoute(deckService)(req, res, next);

    return { res, next };
}

describe('GET /api/user/:username/decks', function () {
    beforeEach(function () {
        this.decks = [{ name: 'Arrensight', cards: [{ id: 'juggle', count: 1 }] }];
        this.deckService = {
            findAllByUserName: jasmine.createSpy('findAllByUserName').and.resolveTo(this.decks)
        };
    });

    it('refuses users who cannot manage users', async function () {
        const { res } = await callUserDecks(this.deckService, {
            user: { permissions: { canVerifyDecks: true } },
            params: { username: 'someone' },
            query: {}
        });

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.send).toHaveBeenCalledTimes(1);
        expect(this.deckService.findAllByUserName).not.toHaveBeenCalled();
    });

    it("sends the user's decks as stored, filtered by name", async function () {
        const { res } = await callUserDecks(this.deckService, {
            user: { permissions: { canManageUsers: true } },
            params: { username: 'someone' },
            query: { name: 'arren' }
        });

        expect(this.deckService.findAllByUserName).toHaveBeenCalledWith('someone', 'arren');
        expect(res.send).toHaveBeenCalledOnceWith({
            success: true,
            numDecks: 1,
            decks: this.decks
        });
    });

    it('ignores a name that is not a string', async function () {
        await callUserDecks(this.deckService, {
            user: { permissions: { canManageUsers: true } },
            params: { username: 'someone' },
            query: { name: { $ne: '' } }
        });

        expect(this.deckService.findAllByUserName).toHaveBeenCalledWith('someone', '');
    });
});

describe('AshesDeckService.findAllByUserName', function () {
    beforeEach(function () {
        this.collection = jasmine.createSpyObj('decks', ['find', 'createIndex']);
        this.collection.find.and.returnValue({ toArray: async () => [] });
        this.collection.createIndex.and.resolveTo('index');
        this.service = new AshesDeckService({}, { collection: () => this.collection });
    });

    it('finds all the user decks, chimera included, newest first', async function () {
        await this.service.findAllByUserName('someone');

        expect(this.collection.find).toHaveBeenCalledWith(
            { username: 'someone' },
            { sort: { lastUpdated: -1 } }
        );
    });

    it('matches the name as plain text, ignoring case', async function () {
        await this.service.findAllByUserName('someone', 'a.b (2)');

        expect(this.collection.find.calls.mostRecent().args[0]).toEqual({
            username: 'someone',
            name: { $regex: 'a\\.b \\(2\\)', $options: 'i' }
        });
    });
});
