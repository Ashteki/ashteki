const { ObjectId } = require('mongodb');

const AshesDeckService = require('../../../server/services/AshesDeckService');

// "Update" on a deck linked to ashes.live replaces its cards with the list from there, which
// doesn't have the first five chosen here
describe('AshesDeckService update from ashes.live', function () {
    const hexId = '64b7f0c2a1b2c3d4e5f60718';

    beforeEach(function () {
        this.stored = {
            _id: new ObjectId(hexId),
            username: 'owner',
            name: 'Burn',
            cards: [
                { id: 'molten-gold', count: 3, ff: true },
                { id: 'final-cry', count: 3, ff: true },
                { id: 'hammer-knight', count: 2, ff: false }
            ]
        };
        this.collection = jasmine.createSpyObj('decks', ['findOne', 'updateOne', 'insertOne']);
        this.collection.findOne.and.callFake(async () => structuredClone(this.stored));
        this.collection.updateOne.and.callFake(async (query, change) => {
            Object.assign(this.stored, change.$set);
        });
        this.collection.insertOne.and.callFake(async (doc) => {
            this.stored = doc;
            doc._id = new ObjectId(hexId);
            return { insertedId: doc._id };
        });
        this.service = new AshesDeckService({}, { collection: () => this.collection });

        spyOn(this.service, 'getAshesLiveDeck').and.resolveTo({
            title: 'Burn 2',
            phoenixborn: { stub: 'aradel-summergaard' },
            dice: [{ name: 'natural', count: 10 }],
            cards: [
                { stub: 'molten-gold', count: 2 },
                { stub: 'hammer-knight', count: 3 },
                { stub: 'summon-blue-jaguar', count: 3 }
            ],
            conjurations: []
        });
        this.import = (resync) =>
            this.service.import({ username: 'owner' }, { id: hexId, uuid: 'uuid' }, resync);
    });

    it('keeps the first five marks of the cards still in the deck', async function () {
        const deck = await this.import(true);

        expect(deck.name).toBe('Burn 2');
        expect(deck.cards).toEqual([
            { id: 'molten-gold', count: 2, ff: true },
            { id: 'hammer-knight', count: 3 },
            { id: 'summon-blue-jaguar', count: 3 }
        ]);
    });

    it('updates a deck with no cards stored', async function () {
        delete this.stored.cards;

        const deck = await this.import(true);

        expect(deck.cards.length).toBe(3);
        expect(deck.cards.some((c) => c.ff)).toBe(false);
    });

    it("refuses to update someone else's deck", async function () {
        this.stored.username = 'other';

        await expectAsync(this.import(true)).toBeRejectedWithError('No such deck');

        expect(this.service.getAshesLiveDeck).not.toHaveBeenCalled();
        expect(this.collection.updateOne).not.toHaveBeenCalled();
    });

    it('refuses to update a deck that does not exist', async function () {
        this.collection.findOne.and.resolveTo(null);

        await expectAsync(this.import(true)).toBeRejectedWithError('No such deck');

        expect(this.collection.updateOne).not.toHaveBeenCalled();
    });

    it('marks no first five on a new import', async function () {
        const deck = await this.import(false);

        expect(deck.cards.some((c) => c.ff)).toBe(false);
    });
});
