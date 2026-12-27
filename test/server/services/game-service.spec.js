const GameService = require('../../../server/services/AshesGameService');

describe('AshesGameService', function () {
    beforeEach(function () {
        const cursor = (docs) => ({ toArray: async () => docs });
        this.stored = [];
        this.collection = {
            createIndex: jasmine.createSpy('createIndex').and.resolveTo('index'),
            find: jasmine.createSpy('find').and.callFake(() => cursor(this.stored)),
            findOne: jasmine.createSpy('findOne').and.resolveTo(null),
            aggregate: jasmine.createSpy('aggregate').and.callFake(() => cursor(this.stored))
        };
        this.service = new GameService({}, { collection: () => this.collection });
        this.optionsOf = (spy) => spy.calls.mostRecent().args[1];
    });

    it('indexes what games are looked up by, once', async function () {
        await this.service.findByUserName('me');
        await this.service.getGameById('game1');

        expect(this.collection.createIndex.calls.allArgs()).toEqual([
            [{ 'players.name': 1, startedAt: -1 }],
            [{ gameId: 1 }],
            [{ 'pairing.id': 1 }, { sparse: true }],
            [{ label: 1, startedAt: -1 }, { partialFilterExpression: { label: { $gt: '' } } }]
        ]);
    });

    it('tries to index again on the next lookup after a failure', async function () {
        this.collection.createIndex.and.rejectWith(new Error('not connected'));
        await this.service.getGameById('game1');
        await new Promise((resolve) => setImmediate(resolve));

        this.collection.createIndex.calls.reset();
        await this.service.getGameById('game1');

        expect(this.collection.createIndex).toHaveBeenCalled();
    });

    it("has the database turn a list's chat into whether there is any", async function () {
        await this.service.findByUserName('me');
        await this.service.getTaggedGames('PHX', {});

        for (const [pipeline] of this.collection.aggregate.calls.allArgs()) {
            const set = pipeline.find((stage) => stage.$set);
            expect(set.$set.chat).toEqual({ $gt: [{ $ifNull: ['$chat', ''] }, ''] });
        }
        expect(this.collection.aggregate).toHaveBeenCalledTimes(2);
    });

    it('puts the given player first in their games', async function () {
        this.stored = [{ players: [{ name: 'other' }, { name: 'me' }], chat: true }];

        const [game] = await this.service.findByUserName('me');

        expect(game.players.map((p) => p.name)).toEqual(['me', 'other']);
        expect(game.chat).toBe(true);
    });

    it('leaves the chat and decks out for stats, reports and league games', async function () {
        const forLists = jasmine.objectContaining({ projection: { chat: 0, decks: 0 } });

        await this.service.getStatsByUserName('me');
        expect(this.optionsOf(this.collection.find)).toEqual(forLists);
        await this.service.getSurvivalStatsByUserName('me');
        expect(this.optionsOf(this.collection.find)).toEqual(forLists);
        await this.service.getTagReport('PHX', {});
        expect(this.optionsOf(this.collection.find)).toEqual(forLists);
        await this.service.getLeagueGame('pairing1');
        expect(this.optionsOf(this.collection.findOne)).toEqual(forLists);
    });

    it('counts a league pairing as played only by a game with a winner', async function () {
        await this.service.getLeagueGame('pairing1');

        expect(this.collection.findOne.calls.mostRecent().args[0]).toEqual({
            'pairing.id': 'pairing1',
            finishedAt: { $ne: null },
            winner: { $ne: null }
        });
    });

    it('reads the chat of a single game', async function () {
        await this.service.getGameById('game1');

        expect(this.optionsOf(this.collection.findOne)).toBeUndefined();
    });
});
