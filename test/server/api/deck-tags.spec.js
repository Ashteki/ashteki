const decks = require('../../../server/api/decks');
const AshesDeckService = require('../../../server/services/AshesDeckService');

// Registers the deck routes on a fake server: routes['PUT /api/decks/:id/tags'] is the handler
function deckRoutes(options) {
    const routes = {};
    const register =
        (method) =>
        (path, ...handlers) =>
            (routes[`${method} ${path}`] = handlers[handlers.length - 1]);
    decks.init(
        {
            get: register('GET'),
            post: register('POST'),
            put: register('PUT'),
            patch: register('PATCH'),
            delete: register('DELETE')
        },
        options
    );

    return routes;
}

async function call(routes, route, req) {
    const res = jasmine.createSpyObj('res', ['send', 'status']);
    res.status.and.returnValue(res);
    const next = jasmine.createSpy('next');

    await routes[route](Object.assign({ params: {}, query: {}, body: {} }, req), res, next);
    expect(next).not.toHaveBeenCalled();

    return res;
}

describe('AshesDeckService.normalizeTags', function () {
    const normalize = AshesDeckService.normalizeTags;

    it('trims tags and makes each run of spaces one', function () {
        expect(normalize(['  Store   champs ', 'Testing'])).toEqual(['Store champs', 'Testing']);
    });

    it('drops blanks, non-strings and repeats, keeping the first spelling', function () {
        expect(normalize(['Casual', '', '   ', 3, null, { $ne: '' }, 'casual', 'CASUAL'])).toEqual([
            'Casual'
        ]);
    });

    it('gives no tags for anything but an array', function () {
        expect(normalize(undefined)).toEqual([]);
        expect(normalize('Casual')).toEqual([]);
        expect(normalize({ 0: 'Casual' })).toEqual([]);
    });

    it('cuts long tags and keeps at most 20', function () {
        expect(normalize(['x'.repeat(50)])).toEqual(['x'.repeat(30)]);

        const many = Array.from({ length: 25 }, (_, i) => `tag ${i}`);
        expect(normalize(many)).toEqual(many.slice(0, 20));
    });
});

describe('AshesDeckService tags', function () {
    beforeEach(function () {
        this.collection = jasmine.createSpyObj('decks', [
            'find',
            'aggregate',
            'countDocuments',
            'updateOne',
            'insertOne',
            'createIndex'
        ]);
        this.collection.find.and.returnValue({ toArray: async () => [] });
        this.collection.createIndex.and.resolveTo('index');
        this.service = new AshesDeckService({}, { collection: () => this.collection });
    });

    it('filters the deck list by tag', async function () {
        await this.service.findByUserName('someone', {
            filter: [
                { name: 'name', value: '' },
                { name: 'tag', value: 'Tournament' }
            ]
        });

        expect(this.collection.find.calls.mostRecent().args[0]).toEqual({
            username: 'someone',
            mode: { $ne: 'chimera' },
            tags: 'Tournament'
        });
    });

    it('ignores a tag filter that is not a string', async function () {
        await this.service.findByUserName('someone', {
            filter: [{ name: 'tag', value: { $ne: '' } }]
        });

        expect(this.collection.find.calls.mostRecent().args[0]).toEqual({
            username: 'someone',
            mode: { $ne: 'chimera' }
        });
    });

    it('filters the deck list to untagged decks', async function () {
        await this.service.findByUserName('someone', {
            filter: [{ name: 'untagged', value: 'true' }]
        });

        expect(this.collection.find.calls.mostRecent().args[0]).toEqual({
            username: 'someone',
            mode: { $ne: 'chimera' },
            'tags.0': { $exists: false }
        });
    });

    it('counts the decks with each tag, the tags in alphabetical order', async function () {
        this.collection.aggregate.and.returnValue({
            toArray: async () => [
                { _id: 'testing', count: 2 },
                { _id: 'Casual', count: 5 }
            ]
        });
        this.collection.countDocuments.and.callFake(async (query) =>
            query['tags.0'] ? 3 : query.favourite ? 1 : 9
        );

        const counts = await this.service.getTagCounts('someone');

        expect(counts).toEqual({
            total: 9,
            untagged: 3,
            favourites: 1,
            tags: [
                { name: 'Casual', count: 5 },
                { name: 'testing', count: 2 }
            ]
        });
        expect(this.collection.aggregate.calls.argsFor(0)[0][0]).toEqual({
            $match: { username: 'someone', mode: { $ne: 'chimera' } }
        });
    });

    it('saves tags without changing lastUpdated', async function () {
        await this.service.setTags('0123456789abcdef01234567', [' Casual ', 'casual', 'Testing']);

        const [query, update] = this.collection.updateOne.calls.argsFor(0);
        expect(query._id.toString()).toBe('0123456789abcdef01234567');
        expect(update).toEqual({ $set: { tags: ['Casual', 'Testing'] } });
    });

    it("keeps a new deck's tags, and gives a deck without any no tags", async function () {
        this.collection.insertOne.and.resolveTo({});

        const copy = await this.service.create({ name: 'Copy', username: 'someone', tags: ['A'] });
        const plain = await this.service.create({ name: 'New', username: 'someone' });

        expect(copy.tags).toEqual(['A']);
        expect(plain.tags).toEqual([]);
    });
});

describe('deck tag routes', function () {
    beforeEach(function () {
        this.deck = { _id: 'deck1', username: 'someone', tags: [] };
        this.deckService = {
            getById: jasmine
                .createSpy('getById')
                .and.callFake(async (id) => (id === 'deck1' ? this.deck : null)),
            setTags: jasmine.createSpy('setTags').and.resolveTo({}),
            getTagCounts: jasmine
                .createSpy('getTagCounts')
                .and.resolveTo({ total: 2, untagged: 1, favourites: 0, tags: [] })
        };
        this.routes = deckRoutes({ deckService: this.deckService });
    });

    it('registers the tag counts before the route for one deck, so "tags" is not a deck id', function () {
        const paths = Object.keys(this.routes);
        expect(paths.indexOf('GET /api/decks/tags')).toBeLessThan(
            paths.indexOf('GET /api/decks/:id')
        );
    });

    it("sends the user's tag counts", async function () {
        const res = await call(this.routes, 'GET /api/decks/tags', {
            user: { username: 'someone' }
        });

        expect(this.deckService.getTagCounts).toHaveBeenCalledWith('someone');
        expect(res.send).toHaveBeenCalledWith({
            success: true,
            total: 2,
            untagged: 1,
            favourites: 0,
            tags: []
        });
    });

    it("sets the deck's tags, cleaned", async function () {
        const res = await call(this.routes, 'PUT /api/decks/:id/tags', {
            user: { username: 'someone' },
            params: { id: 'deck1' },
            body: { tags: [' Testing ', 'testing', 'Casual'] }
        });

        expect(this.deckService.setTags).toHaveBeenCalledWith('deck1', ['Testing', 'Casual']);
        expect(res.send).toHaveBeenCalledWith({
            success: true,
            deckId: 'deck1',
            tags: ['Testing', 'Casual']
        });
    });

    it("refuses to tag someone else's deck", async function () {
        const res = await call(this.routes, 'PUT /api/decks/:id/tags', {
            user: { username: 'other' },
            params: { id: 'deck1' },
            body: { tags: ['Mine now'] }
        });

        expect(res.status).toHaveBeenCalledWith(401);
        expect(this.deckService.setTags).not.toHaveBeenCalled();
    });

    it('answers 404 for a deck that does not exist', async function () {
        const res = await call(this.routes, 'PUT /api/decks/:id/tags', {
            user: { username: 'someone' },
            params: { id: 'nope' },
            body: { tags: ['A'] }
        });

        expect(res.status).toHaveBeenCalledWith(404);
        expect(this.deckService.setTags).not.toHaveBeenCalled();
    });
});
