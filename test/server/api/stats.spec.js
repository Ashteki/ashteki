const stats = require('../../../server/api/stats');

// as the mongodb driver's: neither a list nor a promise
function cursor(docs) {
    return {
        toArray: async () => docs,
        async *[Symbol.asyncIterator]() {
            yield* docs;
        }
    };
}

describe('card and Phoenixborn stats', function () {
    beforeEach(function () {
        const routes = {};
        const players = [
            { name: 'ann', deck: 'Jessa Na Ni' },
            { name: 'bob', deck: 'Aradel Summergaard' }
        ];
        this.games = [
            {
                players,
                winner: 'ann',
                chat: 'ann plays Iron Worker\nnatural class die: ann plays Iron Worker\nbob plays Hammer Knight'
            },
            { players, winner: 'ann', chat: 'bob plays Iron Worker' }
        ];
        this.find = jasmine.createSpy('find').and.callFake(() => cursor(this.games));
        stats.init(
            { get: (path, ...handlers) => (routes[path] = handlers.at(-1)) },
            { gameService: { games: { find: this.find } } }
        );
        this.ask = async (path, query, user = { permissions: { isAdmin: true } }) => {
            const res = jasmine.createSpyObj('res', ['send', 'setHeader', 'status']);
            res.status.and.returnValue(res);
            this.next = jasmine.createSpy('next');
            await routes[path]({ query, user }, res, this.next);
            return res.send.calls.mostRecent()?.args[0];
        };
    });

    it('counts the plays of a card', async function () {
        expect(await this.ask('/api/cardstats', { card: 'Iron Worker' })).toEqual(
            jasmine.objectContaining({ totalGames: 2, winnerPlays: 2, loserPlays: 1 })
        );
    });

    it('gives every card played as CSV, once a player a game', async function () {
        const lines = (await this.ask('/api/cardstats/csv', { start: '2026-01-01' })).split('\n');

        expect(lines[0]).toBe('Game Count: 2');
        expect(lines).toContain('"Iron Worker",2,1,1,2,0,"[]",50,2');
        expect(lines).toContain('"Hammer Knight",1,0,1,1,0,"[]",0,1');
        expect(this.find.calls.mostRecent().args[0].finishedAt).toEqual({
            $gte: new Date('2026-01-01')
        });
    });

    it('goes on past a game it leaves out', async function () {
        this.games.unshift({ ...this.games[0], solo: true }, { ...this.games[0], chat: '' });

        expect(await this.ask('/api/cardstats/csv', {})).toContain('"Iron Worker",2,');
    });

    it("gives the Phoenixborn's results as CSV", async function () {
        const lines = (await this.ask('/api/pbstats/csv', {})).split('\n');

        expect(lines[0]).toBe('Game Count: 2');
        expect(lines).toContain('"Jessa Na Ni",2,2,0');
        expect(lines).toContain('"Aradel Summergaard",2,0,2');
    });

    it('passes on a failed query, so the request is answered', async function () {
        this.find.and.returnValue({ toArray: () => Promise.reject(new Error('away')) });
        await this.ask('/api/pbstats/csv', {});

        expect(this.next).toHaveBeenCalledWith(new Error('away'));
    });
});
