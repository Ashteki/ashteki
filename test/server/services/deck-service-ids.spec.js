const { ObjectId } = require('mongodb');

const AshesDeckService = require('../../../server/services/AshesDeckService');

// The deck routes pass deck ids as the strings in the URL; MongoDB stores them as ObjectIds
describe('AshesDeckService deck ids', function () {
    const hexId = '64b7f0c2a1b2c3d4e5f60718';

    beforeEach(function () {
        this.collection = jasmine.createSpyObj('decks', [
            'findOne',
            'updateOne',
            'deleteOne',
            'insertOne'
        ]);
        this.collection.findOne.and.resolveTo(null);
        this.collection.updateOne.and.resolveTo({});
        this.collection.deleteOne.and.resolveTo({});
        this.collection.insertOne.and.callFake(async (doc) => {
            doc._id = new ObjectId(hexId);
            return { insertedId: doc._id };
        });
        this.service = new AshesDeckService({}, { collection: () => this.collection });
        this.queriedId = (spy) => spy.calls.mostRecent().args[0]._id;
    });

    it('gets a deck by the ObjectId its id stands for', async function () {
        await this.service.getById(hexId);

        expect(this.queriedId(this.collection.findOne)).toEqual(new ObjectId(hexId));
    });

    it('updates a deck by the ObjectId of its id', async function () {
        await this.service.update({ id: hexId, name: 'Burn' });

        expect(this.queriedId(this.collection.updateOne)).toEqual(new ObjectId(hexId));
    });

    it('updates a deck by its stored _id', async function () {
        const id = new ObjectId(hexId);

        await this.service.update({ _id: id, name: 'Burn' });

        expect(this.queriedId(this.collection.updateOne)).toBe(id);
    });

    it('deletes a deck by the ObjectId of its id', async function () {
        await this.service.delete(hexId);

        expect(this.queriedId(this.collection.deleteOne)).toEqual(new ObjectId(hexId));
    });

    it('returns a new deck with its _id', async function () {
        const deck = await this.service.create({ name: 'Burn', username: 'owner' });

        expect(deck._id).toEqual(new ObjectId(hexId));
        expect(deck.username).toBe('owner');
    });
});
