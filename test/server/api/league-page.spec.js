const league = require('../../../server/api/league');

async function callLeague(services, tag, query = {}) {
    const routes = {};
    league.init({ get: (path, handler) => (routes[path] = handler) }, services);
    const res = jasmine.createSpyObj('res', ['send', 'status']);
    res.status.and.returnValue(res);
    await routes['/api/leagues/:tag']({ params: { tag }, query }, res, fail);

    return res;
}

describe('GET /api/leagues/:tag', function () {
    beforeEach(function () {
        const pairing = { id: 'p', player1: 'Al', player2: 'BYE' };
        this.services = {
            leagueService: {
                getRounds: jasmine
                    .createSpy('getRounds')
                    .and.resolveTo([{ datePaired: new Date('2026-03-01'), pairings: [pairing] }]),
                getNameLinks: async () => [{ discordName: 'Al', ashtekiName: 'alice' }]
            },
            gameService: {
                findLeagueGames: jasmine.createSpy('findLeagueGames').and.resolveTo([])
            }
        };
    });

    it("sends the league's year, with linked names", async function () {
        const res = await callLeague(this.services, 'phx', { year: '2026' });
        const page = res.send.calls.mostRecent().args[0];

        expect(page.success).toBe(true);
        expect(page.event).toEqual(
            jasmine.objectContaining({ kind: 'league', name: 'Phoenix League', year: 2026 })
        );
        expect(page.rounds[0].matches[0].players[0].name).toBe('alice');
        expect(this.services.gameService.findLeagueGames).toHaveBeenCalledOnceWith(
            'PHX',
            new Date('2026-01-01'),
            jasmine.any(Date)
        );
    });

    it('has no other leagues', async function () {
        for (const tag of ['xyz', 'constructor']) {
            const res = await callLeague(this.services, tag);

            expect(res.status).toHaveBeenCalledWith(404);
        }
        expect(this.services.leagueService.getRounds).not.toHaveBeenCalled();
    });
});
