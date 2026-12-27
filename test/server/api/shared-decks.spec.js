const decks = require('../../../server/api/decks');
const AshesDeckService = require('../../../server/services/AshesDeckService');
const SharedDeckService = require('../../../server/services/SharedDeckService');

// Registers the deck routes on a fake server: routes['POST /api/decks/:id/share'] is the handler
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

    await routes[route](Object.assign({ params: {}, query: {} }, req), res, next);
    expect(next).not.toHaveBeenCalled();

    return res;
}

// A fake sharedDecks collection that behaves like the MongoDB driver's for the calls the service makes
function fakeCollection() {
    const docs = [];
    const matches = (query) => (doc) => Object.keys(query).every((k) => doc[k] === query[k]);

    return {
        docs,
        find(query, options = {}) {
            let found = docs.filter(matches(query));
            if (options.sort && options.sort.shared === -1) {
                found = [...found].sort((a, b) => b.shared - a.shared);
            }

            return { toArray: async () => found };
        },
        async findOne(query, options) {
            const [found] = await this.find(query, options).toArray();
            return found || null;
        },
        // the driver gives the document itself its _id
        insertOne: async (doc) => {
            doc._id = 'shared' + docs.length;
            docs.push(doc);
            return { acknowledged: true, insertedId: doc._id };
        },
        deleteOne: async (query) => {
            const i = docs.findIndex(matches(query));
            if (i >= 0) {
                docs.splice(i, 1);
            }

            return { acknowledged: true, deletedCount: i >= 0 ? 1 : 0 };
        }
    };
}

function makeDeck(overrides = {}) {
    return Object.assign(
        {
            _id: 'deck1',
            username: 'owner',
            name: 'Burn',
            phoenixborn: [{ id: 'jessa-na-ni', count: 1 }],
            cards: [{ id: 'final-cry', count: 3, ff: true }],
            conjurations: [{ id: 'sleeping-widow', count: 2 }],
            dicepool: [{ magic: 'ceremonial', count: 10 }],
            notes: 'Burn them early',
            favourite: true,
            ashesLiveUuid: 'abc',
            lastUpdated: new Date('2026-01-01')
        },
        overrides
    );
}

describe('SharedDeckService', function () {
    beforeEach(function () {
        this.collection = fakeCollection();
        this.time = 0;
        this.ids = 0;
        this.service = new SharedDeckService(
            {},
            { collection: () => this.collection },
            {
                now: () => new Date(Date.UTC(2026, 0, 1) + ++this.time * 1000),
                newId: () => 'uuid-' + ++this.ids
            }
        );
    });

    it("copies the deck's list and description, not its other details", async function () {
        const share = await this.service.share(makeDeck());

        expect(share.shareId).toBe('uuid-1');
        expect(share.deckId).toBe('deck1');
        expect(share.username).toBe('owner');
        expect(share.name).toBe('Burn');
        expect(share.cards).toEqual([{ id: 'final-cry', count: 3, ff: true }]);
        expect(share.dicepool).toEqual([{ magic: 'ceremonial', count: 10 }]);
        expect(share.notes).toBe('Burn them early');
        expect(share.favourite).toBeUndefined();
        expect(share.ashesLiveUuid).toBeUndefined();
    });

    it('gives the latest snapshot again while the list is the same', async function () {
        const first = await this.service.share(makeDeck());
        // a favourite change doesn't change the list
        const again = await this.service.share(
            makeDeck({ favourite: false, lastUpdated: new Date() })
        );

        expect(again.shareId).toBe(first.shareId);
        expect(this.collection.docs.length).toBe(1);
    });

    it('makes a new snapshot once the list has changed, keeping the old one', async function () {
        const first = await this.service.share(makeDeck());
        const second = await this.service.share(
            makeDeck({ cards: [{ id: 'final-cry', count: 2, ff: true }] })
        );

        expect(second.shareId).not.toBe(first.shareId);
        const old = await this.service.getByShareId(first.shareId);
        expect(old.cards).toEqual([{ id: 'final-cry', count: 3, ff: true }]);

        const shares = await this.service.findByDeckId('deck1');
        expect(shares.map((s) => s.shareId)).toEqual([second.shareId, first.shareId]);
    });

    it('makes a new snapshot once the description has changed', async function () {
        const first = await this.service.share(makeDeck());
        const second = await this.service.share(makeDeck({ notes: 'Burn them late' }));

        expect(second.shareId).not.toBe(first.shareId);
        expect(second.notes).toBe('Burn them late');
        expect((await this.service.getByShareId(first.shareId)).notes).toBe('Burn them early');
    });

    it('takes an empty description as none', async function () {
        const first = await this.service.share(makeDeck({ notes: undefined }));
        const again = await this.service.share(makeDeck({ notes: '' }));

        expect(again.shareId).toBe(first.shareId);
    });

    it('makes a new snapshot when the latest was deleted', async function () {
        const first = await this.service.share(makeDeck());
        await this.service.delete(first.shareId);
        const second = await this.service.share(makeDeck());

        expect(second.shareId).not.toBe(first.shareId);
        expect(await this.service.getByShareId(first.shareId)).toBeNull();
    });

    it("keeps a chimera deck's ultimate and behaviour", async function () {
        const share = await this.service.share(
            makeDeck({
                mode: 'chimera',
                ultimate: [{ id: 'viros-ultimate-1', count: 1 }],
                behaviour: [{ id: 'viros-behaviour-1', count: 1 }]
            })
        );

        expect(share.mode).toBe('chimera');
        expect(share.ultimate).toEqual([{ id: 'viros-ultimate-1', count: 1 }]);
        expect(share.behaviour).toEqual([{ id: 'viros-behaviour-1', count: 1 }]);
    });
});

describe('shared deck routes', function () {
    beforeEach(function () {
        this.deck = makeDeck();
        this.deckService = {
            getById: jasmine
                .createSpy('getById')
                .and.callFake(async (id) => (id === 'deck1' ? this.deck : null))
        };
        this.cards = {
            'jessa-na-ni': { name: 'Jessa Na Ni' },
            'final-cry': { name: 'Final Cry' },
            'sleeping-widow': { name: 'Sleeping Widow' }
        };
        this.cardService = { getAllCards: async () => this.cards };
        this.collection = fakeCollection();
        this.ids = 0;
        this.sharedDeckService = new SharedDeckService(
            {},
            { collection: () => this.collection },
            { newId: () => 'uuid-' + ++this.ids, now: () => new Date('2026-12-17T10:00:00Z') }
        );
        this.routes = deckRoutes({
            deckService: this.deckService,
            cardService: this.cardService,
            sharedDeckService: this.sharedDeckService
        });
        this.owner = { username: 'owner' };
    });

    describe('POST /api/decks/:id/share', function () {
        it("shares a snapshot of the user's deck", async function () {
            const res = await call(this.routes, 'POST /api/decks/:id/share', {
                user: this.owner,
                params: { id: 'deck1' }
            });

            expect(res.send).toHaveBeenCalledOnceWith({
                success: true,
                deckId: 'deck1',
                share: { shareId: 'uuid-1', shared: new Date('2026-12-17T10:00:00Z') }
            });
            expect(this.collection.docs.length).toBe(1);
        });

        it("refuses someone else's deck", async function () {
            const res = await call(this.routes, 'POST /api/decks/:id/share', {
                user: { username: 'other' },
                params: { id: 'deck1' }
            });

            expect(res.status).toHaveBeenCalledWith(401);
            expect(this.collection.docs.length).toBe(0);
        });

        it('answers 404 for a deck that does not exist', async function () {
            const res = await call(this.routes, 'POST /api/decks/:id/share', {
                user: this.owner,
                params: { id: 'nope' }
            });

            expect(res.status).toHaveBeenCalledWith(404);
        });

        it('refuses a deck with unreleased cards, naming them', async function () {
            this.cards['final-cry'].restricted = true;
            const res = await call(this.routes, 'POST /api/decks/:id/share', {
                user: this.owner,
                params: { id: 'deck1' }
            });

            expect(res.send.calls.mostRecent().args[0].success).toBe(false);
            expect(res.send.calls.mostRecent().args[0].message).toContain('Final Cry');
            expect(this.collection.docs.length).toBe(0);
        });
    });

    describe('GET /api/decks/:id/shares', function () {
        it("lists the deck's snapshots for its owner", async function () {
            await this.sharedDeckService.share(this.deck);
            const res = await call(this.routes, 'GET /api/decks/:id/shares', {
                user: this.owner,
                params: { id: 'deck1' }
            });

            expect(res.send).toHaveBeenCalledOnceWith({
                success: true,
                deckId: 'deck1',
                shares: [{ shareId: 'uuid-1', shared: new Date('2026-12-17T10:00:00Z') }]
            });
        });

        it("refuses someone else's deck", async function () {
            const res = await call(this.routes, 'GET /api/decks/:id/shares', {
                user: { username: 'other' },
                params: { id: 'deck1' }
            });

            expect(res.status).toHaveBeenCalledWith(401);
        });
    });

    describe('GET /api/shared-decks/:shareId', function () {
        it('sends the snapshot to anyone, with the description but not the deck id', async function () {
            await this.sharedDeckService.share(this.deck);
            // edits after sharing don't change the link
            this.deck.cards = [{ id: 'final-cry', count: 1 }];

            const res = await call(this.routes, 'GET /api/shared-decks/:shareId', {
                params: { shareId: 'uuid-1' }
            });

            const sent = res.send.calls.mostRecent().args[0];
            expect(sent.success).toBe(true);
            expect(sent.deck.cards).toEqual([{ id: 'final-cry', count: 3, ff: true }]);
            expect(sent.deck.username).toBe('owner');
            expect(sent.deck.shareId).toBe('uuid-1');
            expect(sent.deck.notes).toBe('Burn them early');
            expect(sent.deck.deckId).toBeUndefined();
            expect(sent.deck._id).toBeUndefined();
        });

        it('still works after the deck is deleted', async function () {
            await this.sharedDeckService.share(this.deck);
            this.deck = null;

            const res = await call(this.routes, 'GET /api/shared-decks/:shareId', {
                params: { shareId: 'uuid-1' }
            });

            expect(res.send.calls.mostRecent().args[0].success).toBe(true);
        });

        it('answers 404 for an unknown link', async function () {
            const res = await call(this.routes, 'GET /api/shared-decks/:shareId', {
                params: { shareId: 'uuid-9' }
            });

            expect(res.status).toHaveBeenCalledWith(404);
        });

        it('answers 404 if one of its cards has become restricted', async function () {
            await this.sharedDeckService.share(this.deck);
            this.cards['sleeping-widow'].restricted = true;

            const res = await call(this.routes, 'GET /api/shared-decks/:shareId', {
                params: { shareId: 'uuid-1' }
            });

            expect(res.status).toHaveBeenCalledWith(404);
        });
    });

    describe('DELETE /api/shared-decks/:shareId', function () {
        beforeEach(async function () {
            await this.sharedDeckService.share(this.deck);
        });

        it('lets the owner stop sharing, so the link no longer works', async function () {
            const res = await call(this.routes, 'DELETE /api/shared-decks/:shareId', {
                user: this.owner,
                params: { shareId: 'uuid-1' }
            });

            expect(res.send).toHaveBeenCalledOnceWith({
                success: true,
                deckId: 'deck1',
                shareId: 'uuid-1'
            });

            const get = await call(this.routes, 'GET /api/shared-decks/:shareId', {
                params: { shareId: 'uuid-1' }
            });
            expect(get.status).toHaveBeenCalledWith(404);
        });

        it('refuses anyone else', async function () {
            const res = await call(this.routes, 'DELETE /api/shared-decks/:shareId', {
                user: { username: 'other' },
                params: { shareId: 'uuid-1' }
            });

            expect(res.status).toHaveBeenCalledWith(401);
            expect(this.collection.docs.length).toBe(1);
        });
    });
});

describe('copying a shared deck', function () {
    beforeEach(async function () {
        this.shared = fakeCollection();
        this.sharedDeckService = new SharedDeckService(
            {},
            { collection: () => this.shared },
            { newId: () => 'uuid-1' }
        );
        await this.sharedDeckService.share(makeDeck());

        this.decks = jasmine.createSpyObj('decks', [
            'insertOne',
            'updateOne',
            'findOne',
            'find',
            'createIndex'
        ]);
        this.decks.insertOne.and.callFake(async (doc) => {
            doc._id = 'copy1';
        });
        this.decks.updateOne.and.resolveTo({});
        this.decks.findOne.and.resolveTo(null);
        this.decks.find.and.returnValue({ toArray: async () => [] });
        this.decks.createIndex.and.resolveTo('index');
        this.deckService = new AshesDeckService({}, { collection: () => this.decks });
        const routes = deckRoutes({
            deckService: this.deckService,
            cardService: { getAllCards: async () => ({}) },
            sharedDeckService: this.sharedDeckService
        });
        this.save = (body) =>
            call(routes, 'POST /api/decks', {
                user: { username: 'copier' },
                body: { deckName: 'Burn', ...body }
            });
        this.stored = () => this.decks.insertOne.calls.mostRecent().args[0];
    });

    it('records the snapshot, deck and user it came from', async function () {
        await this.save({ shareId: 'uuid-1' });

        expect(this.stored().username).toBe('copier');
        expect(this.stored().copiedFrom).toEqual({
            shareId: 'uuid-1',
            deckId: 'deck1',
            username: 'owner'
        });
    });

    it("does not send the copier the original deck's id", async function () {
        const res = await this.save({ shareId: 'uuid-1' });

        const { deck } = res.send.calls.mostRecent().args[0];
        expect(deck._id).toBe('copy1');
        expect(deck.copiedFrom).toEqual({ shareId: 'uuid-1', username: 'owner' });

        const projection = { 'copiedFrom.deckId': 0 };
        await this.deckService.getById('copy1');
        expect(this.decks.findOne.calls.mostRecent().args[1]).toEqual({ projection });
        await this.deckService.findByUserName('copier');
        expect(this.decks.find.calls.mostRecent().args[1]).toEqual({ projection });
    });

    it('ignores a source the client makes up', async function () {
        await this.save({ copiedFrom: { shareId: 'x', deckId: 'y', username: 'z' } });

        expect(this.stored().copiedFrom).toBeUndefined();
    });

    it('still saves the deck when the snapshot is gone', async function () {
        await this.sharedDeckService.delete('uuid-1');
        const res = await this.save({ shareId: 'uuid-1' });

        expect(res.send.calls.mostRecent().args[0].success).toBe(true);
        expect(this.stored().copiedFrom).toBeUndefined();
    });

    it('ignores a share id that is not a string', async function () {
        spyOn(this.sharedDeckService, 'getByShareId').and.callThrough();
        await this.save({ shareId: { $ne: '' } });

        expect(this.sharedDeckService.getByShareId).not.toHaveBeenCalled();
        expect(this.stored().copiedFrom).toBeUndefined();
    });

    it('leaves the record alone when the copy is edited', async function () {
        await this.deckService.update({ id: 'copy1', deckName: 'Mine', copiedFrom: null });

        const { $set } = this.decks.updateOne.calls.mostRecent().args[1];
        expect($set.name).toBe('Mine');
        expect('copiedFrom' in $set).toBe(false);
    });
});
