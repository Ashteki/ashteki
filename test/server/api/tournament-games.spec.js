const games = require('../../../server/api/games');

describe("a tournament game's record, chat and replay", function () {
    beforeEach(function () {
        const routes = {};
        const noop = () => {};
        const get = (path, ...handlers) => (routes[path] = handlers.at(-1));
        this.canSee = true;
        this.replays = { getReplayForGame: jasmine.createSpy('replay').and.resolveTo(['step']) };
        games.init(
            { get, post: noop },
            {
                gameService: {
                    getGameById: async () => ({
                        gameId: 'g',
                        chat: 'hello',
                        finishedAt: 1,
                        decks: [1]
                    })
                },
                replayService: this.replays,
                tournaments: { rounds: { canSeeGame: async (game, user) => user && this.canSee } }
            }
        );
        this.ask = async (path, user = { username: 'ann' }) => {
            const res = jasmine.createSpyObj('res', ['send', 'attachment']);
            await routes[`/api/game/:id${path}`]({ params: { id: 'g' }, user }, res, fail);
            return res.send.calls.mostRecent().args[0];
        };
    });

    it('are sent to those who may see them', async function () {
        expect((await this.ask('')).game.decks).toEqual([1]);
        expect(await this.ask('/chat')).toContain('hello');
        expect((await this.ask('/replay')).replay).toEqual(['step']);
    });

    it('are kept from the others', async function () {
        this.canSee = false;
        expect(await this.ask('')).toEqual({ success: false, message: jasmine.any(String) });
        expect(await this.ask('/chat')).not.toContain('hello');
        expect((await this.ask('/replay')).success).toBe(false);
        expect(this.replays.getReplayForGame).not.toHaveBeenCalled();
    });
});
