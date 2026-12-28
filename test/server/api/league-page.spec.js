const league = require('../../../server/api/league');

async function callLeague(services, tag, query = {}) {
    const routes = {};
    const noop = () => {};
    const get = (path, ...handlers) => (routes[path] = handlers.at(-1));
    league.init({ get, put: noop, post: noop }, services);
    const res = jasmine.createSpyObj('res', ['send', 'status']);
    res.status.and.returnValue(res);
    await routes['/api/leagues/:tag']({ params: { tag }, query }, res, fail);

    return res;
}

describe('GET /api/leagues/:tag', function () {
    beforeEach(function () {
        const pairing = { id: 'p', player1: 'Al', player2: 'BYE', ashtekiP1: 'alice', bye: true };
        this.services = {
            eventService: {
                findTournamentsOf: async (league) => [{ slug: 'coa', name: `For ${league}` }],
                getLeagueRounds: jasmine
                    .createSpy('getLeagueRounds')
                    .and.resolveTo([{ datePaired: new Date('2026-03-01'), pairings: [pairing] }])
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
        expect(page.tournaments).toEqual([{ slug: 'coa', name: 'For phx-2026' }]);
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
        expect(this.services.eventService.getLeagueRounds).not.toHaveBeenCalled();
    });
});

describe('linking a league name to a user', function () {
    beforeEach(function () {
        this.events = jasmine.createSpyObj('eventService', ['findNamesToLink', 'linkName']);
        this.events.findNamesToLink.and.resolveTo([{ discordName: 'Al' }]);
        this.events.linkName.and.resolveTo(true);
        const routes = {};
        const register = (path, ...handlers) => (routes[path] = handlers.at(-1));
        league.init(
            { get: () => {}, post: () => {}, put: register },
            {
                eventService: this.events,
                gameService: {},
                userService: {
                    getUserByUsername: async (name) =>
                        name === 'alice' ? { _id: 1, username: 'Alice' } : undefined
                }
            }
        );
        this.link = async (permissions, body, tag = 'phx') => {
            const res = jasmine.createSpyObj('res', ['send', 'status']);
            res.status.and.returnValue(res);
            await routes['/api/leagues/:tag/names'](
                { user: { permissions }, params: { tag }, body },
                res,
                fail
            );
            return res;
        };
    });

    it('is for tournament organisers', async function () {
        const res = await this.link({}, { discordName: 'Al', username: 'alice' });
        expect(res.status).toHaveBeenCalledWith(403);
        expect(this.events.linkName).not.toHaveBeenCalled();
    });

    it('needs a user who exists', async function () {
        const permissions = { canManageTournaments: true };
        const unknown = await this.link(permissions, { discordName: 'Al', username: 'bob' });
        expect(unknown.send.calls.first().args[0].success).toBe(false);
        const bad = await this.link(permissions, { discordName: { $ne: '' }, username: 'alice' });
        expect(bad.status).toHaveBeenCalledWith(400);
        expect(this.events.linkName).not.toHaveBeenCalled();

        const linked = await this.link(permissions, { discordName: 'Al', username: ' alice ' });
        expect(linked.send).toHaveBeenCalledWith({ success: true, username: 'Alice' });
        expect(this.events.linkName).toHaveBeenCalledOnceWith('Al', { _id: 1, username: 'Alice' });
    });
});

describe('linking a game to a league match', function () {
    beforeEach(function () {
        const names = ['bob', 'alice'];
        this.record = {
            gameId: 'g',
            startedAt: new Date('2026-09-10'),
            players: names.map((name) => ({ name })),
            winner: 'bob'
        };
        this.match = {
            tag: 'phx',
            pairedAt: new Date('2026-09-07'),
            pairing: { id: 'p', player1: 'Al', player2: 'Bob', ashtekiP1: 'alice' }
        };
        this.games = {
            findLeagueGames: async () => [this.record],
            linkPairing: jasmine.createSpy('linkPairing').and.resolveTo(true),
            findPairingGames: async () => [this.record]
        };
        this.recordGame = jasmine.createSpy('recordGame').and.resolveTo();
        const routes = {};
        league.init(
            {
                get: () => {},
                post: () => {},
                put: (path, ...handlers) => (routes[path] = handlers.at(-1))
            },
            {
                eventService: { findMatch: async () => this.match },
                gameService: this.games,
                userService: {},
                lobby: { getLeagueSync: () => ({ recordGame: this.recordGame }) }
            }
        );
        this.link = async (gameId, permissions = { canManageTournaments: true }, tag = 'phx') => {
            const res = jasmine.createSpyObj('res', ['send', 'status']);
            res.status.and.returnValue(res);
            await routes['/api/leagues/:tag/matches/:pairingId/game'](
                {
                    user: { username: 'org', permissions },
                    params: { tag, pairingId: 'p' },
                    body: { gameId }
                },
                res,
                fail
            );
            return res.send.calls.first().args[0];
        };
    });

    it("gives the game the match's pairing, and the match its result", async function () {
        expect(await this.link('g')).toEqual({ success: true });
        expect(this.games.linkPairing).toHaveBeenCalledOnceWith(
            'g',
            jasmine.objectContaining({ id: 'p', ashtekiP1: 'alice', linkedBy: 'org' })
        );
        expect(this.recordGame).toHaveBeenCalledOnceWith({ ...this.record, pairingId: 'p' });
    });

    it('is for tournament organisers', async function () {
        expect((await this.link('g', {})).message).toBe('Forbidden');
        expect(this.games.linkPairing).not.toHaveBeenCalled();
    });

    it("refuses another league's match, one with a result and other games", async function () {
        expect((await this.link('g', undefined, 'ffl')).success).toBe(false);
        expect((await this.link('other')).success).toBe(false);
        expect((await this.link({ $ne: '' })).success).toBe(false);
        this.match.pairing.result = { type: 'noresult' };
        expect((await this.link('g')).success).toBe(false);
        expect(this.games.linkPairing).not.toHaveBeenCalled();
        expect(this.recordGame).not.toHaveBeenCalled();
    });
});
