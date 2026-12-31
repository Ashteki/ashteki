const decks = require('../../../server/api/decks');

// A user can only change their own decks, whatever ids the request's body has
describe('saving a deck', function () {
    beforeEach(function () {
        const stored = {
            mine: { _id: 'mine', username: 'someone' },
            theirs: { _id: 'theirs', username: 'other' }
        };
        this.deckService = jasmine.createSpyObj('deckService', ['getById', 'update']);
        this.deckService.getById.and.callFake(async (id) => stored[id] || null);
        this.deckService.update.and.resolveTo({});

        let handler;
        const ignore = () => {};
        decks.init(
            {
                get: ignore,
                post: ignore,
                patch: ignore,
                delete: ignore,
                put: (path, ...handlers) => {
                    if (path === '/api/decks/:id') {
                        handler = handlers[handlers.length - 1];
                    }
                }
            },
            { deckService: this.deckService }
        );

        this.save = async (id, body) => {
            const res = jasmine.createSpyObj('res', ['send', 'status']);
            res.status.and.returnValue(res);
            const next = jasmine.createSpy('next');
            await handler({ user: { username: 'someone' }, params: { id }, body }, res, next);
            expect(next).not.toHaveBeenCalled();
            return res;
        };
    });

    it("refuses someone else's deck", async function () {
        const res = await this.save('theirs', { name: 'Taken' });

        expect(res.status).toHaveBeenCalledWith(401);
        expect(this.deckService.update).not.toHaveBeenCalled();
    });

    it('saves the deck in the URL, not one named in the body', async function () {
        await this.save('mine', { id: 'theirs', name: 'Taken' });

        expect(this.deckService.update).toHaveBeenCalledOnceWith({ id: 'mine', name: 'Taken' });
    });
});
