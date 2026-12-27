const { deleteGame } = require('../../server/scripts/deleteGame');
const { deleteOldReplays } = require('../../server/scripts/game/deleteOldReplays');
const { leagueGameQuery } = require('../../server/leagueGames');

const id = '0123456789abcdef01234567';

function makeDb(collections) {
    return { collection: (name) => collections[name] };
}

describe('scripts that delete', function () {
    describe('deleteOldReplays', function () {
        beforeEach(function () {
            this.before = new Date('2026-09-27');
            this.games = {
                find: jasmine.createSpy('find').and.returnValue({
                    toArray: async () => [{ gameId: 'league1' }, { gameId: 'league2' }, {}]
                }),
                updateMany: jasmine.createSpy('updateMany').and.resolveTo({ modifiedCount: 4 })
            };
            this.replays = {
                deleteMany: jasmine.createSpy('deleteMany').and.resolveTo({ deletedCount: 5 })
            };
            this.db = makeDb({ games: this.games, replays: this.replays });
        });

        it('leaves the replays of league games', async function () {
            const result = await deleteOldReplays(this.db, this.before);

            expect(this.games.find.calls.mostRecent().args[0]).toBe(leagueGameQuery);
            expect(this.replays.deleteMany).toHaveBeenCalledOnceWith({
                timeStamp: { $lt: this.before },
                gameId: { $nin: ['league1', 'league2'] }
            });
            expect(this.games.updateMany.calls.mostRecent().args[0].$nor).toEqual([
                leagueGameQuery
            ]);
            expect(result).toEqual({ kept: 2, deletedCount: 5, modifiedCount: 4 });
        });

        it("deletes nothing if the league games can't be read", async function () {
            this.games.find.and.returnValue({ toArray: () => Promise.reject(new Error('away')) });

            await expectAsync(deleteOldReplays(this.db, this.before)).toBeRejected();
            expect(this.replays.deleteMany).not.toHaveBeenCalled();
        });
    });

    describe('deleteGame', function () {
        beforeEach(function () {
            this.games = {
                findOne: jasmine.createSpy('findOne'),
                deleteOne: jasmine.createSpy('deleteOne').and.resolveTo()
            };
            this.db = makeDb({ games: this.games });
        });

        it('refuses a league game', async function () {
            this.games.findOne.and.resolveTo({ _id: id, label: 'FFL' });

            expect(await deleteGame(this.db, id)).toContain('not deleted');
            expect(this.games.deleteOne).not.toHaveBeenCalled();
        });

        it('deletes another game', async function () {
            this.games.findOne.and.resolveTo({ _id: id, label: 'practice' });

            expect(await deleteGame(this.db, id)).toBe('deleted');
            expect(this.games.deleteOne).toHaveBeenCalledOnceWith({ _id: id });
        });
    });
});
