const LeagueSync = require('../../server/LeagueSync');

// an event service that keeps its players and matches in memory
function makeEvents(players, matches) {
    return {
        index: jasmine.createSpy('index').and.resolveTo(),
        findLeagueEvents: async () => [{ rounds: [{ id: 'known', withIds: true }] }],
        addLeagueRound: jasmine.createSpy('addLeagueRound').and.resolveTo(),
        finishEarlierYears: jasmine.createSpy('finishEarlierYears').and.resolveTo(),
        findLeaguePlayers: async () => players.map((player) => ({ ...player })),
        findPlayersByIds: async (ids) =>
            players.filter(({ _id }) => ids.includes(_id)).map((player) => ({ ...player })),
        setPlayerUser: jasmine
            .createSpy('setPlayerUser')
            .and.callFake(async (id, { _id: userId, username }, linkedBy) =>
                Object.assign(
                    players.find(({ _id }) => _id === id),
                    { userId, username, linkedBy }
                )
            ),
        findOpenMatches: jasmine
            .createSpy('findOpenMatches')
            .and.callFake(async () => matches.filter((match) => !match.result)),
        findOpenMatch: async (id) =>
            matches.find((match) => match.pairingId === id && !match.result),
        attachGame: jasmine.createSpy('attachGame').and.resolveTo(),
        setResult: async (id, result) => {
            matches.find((match) => match.pairingId === id).result = result;
        }
    };
}

function makeGame(pairingId, names, winner) {
    return {
        gameId: 'game-' + pairingId,
        finishedAt: '2026-09-08T20:00:00Z',
        players: names.map((name, i) => ({ name, wounds: 10 + i })),
        winner,
        pairing: { id: pairingId }
    };
}

const player = (name, username, linkedBy) => ({ _id: name, discordName: name, username, linkedBy });
const match = (pairingId, ...names) => ({
    pairingId,
    players: names.map((playerId) => ({ playerId }))
});

describe('keeping the leagues up to date', function () {
    beforeEach(function () {
        this.players = [player('Al'), player('Bob D'), player('Cy')];
        this.matches = [match('ab', 'Al', 'Bob D'), match('bc', 'Bob D', 'Cy')];
        this.links = [{ discordName: 'Al', ashtekiName: 'ALICE' }];
        this.users = ['alice', 'bob', 'cyril', 'dan'];
        this.rounds = [];
        this.games = [];
        this.events = makeEvents(this.players, this.matches);
        this.accounts = new Map(); // the users who have linked a Discord account, by its id
        this.sync = new LeagueSync({
            eventService: this.events,
            leagueService: {
                getRoundsToCopy: jasmine
                    .createSpy('getRoundsToCopy')
                    .and.callFake(async (tag) => (tag === 'phx' ? this.rounds : [])),
                getNameLinks: async () => this.links
            },
            gameService: { findPairingGames: async () => this.games },
            discordLinks: { usersOf: async () => this.accounts },
            userService: {
                getUserByUsername: async (name) => {
                    const username = this.users.find((user) => user === name.toLowerCase());
                    return username && { _id: 'id-' + username, username };
                }
            }
        });
        this.usernames = () => this.players.map(({ username }) => username);
    });

    it('adds the rounds it does not have', async function () {
        this.rounds = [
            {
                _id: { toString: () => 'r1', getTimestamp: () => new Date('2023-01-15') },
                pairings: [{ player1: 'Al', player2: 'Bob D' }]
            },
            { _id: 'r2', datePaired: new Date('2026-09-07'), pairings: [{ id: 'ab' }] }
        ];
        const { rounds } = await this.sync.run();

        expect(rounds).toBe(2);
        expect(this.sync.leagueService.getRoundsToCopy).toHaveBeenCalledWith('phx', [
            { id: 'known', withIds: true }
        ]);
        const [first, second] = this.events.addLeagueRound.calls.allArgs();
        // the first ones have no date, and their pairings no id
        expect(first).toEqual([
            'phx',
            {
                id: 'r1',
                pairedAt: new Date('2023-01-15'),
                pairings: [{ id: 'r1-0', player1: 'Al', player2: 'Bob D' }]
            }
        ]);
        expect(second[1].pairings).toEqual([{ id: 'ab' }]);
        expect(this.events.finishEarlierYears).toHaveBeenCalledOnceWith('phx');
    });

    it('finds the users that names are linked to', async function () {
        this.links.push({ discordName: 'Cy', ashtekiName: 'no such user' });
        await this.sync.run();

        expect(this.usernames()).toEqual(['alice', undefined, undefined]);
        expect(this.players[0].linkedBy).toBe('link');
        expect((await this.sync.run()).linked).toBe(0);
    });

    it('believes a link over what a game showed, and a new link over an old one', async function () {
        Object.assign(this.players[0], { username: 'bob', linkedBy: 'game' });
        await this.sync.run();
        expect(this.players[0]).toEqual({ ...player('Al', 'alice', 'link'), userId: 'id-alice' });

        this.links = [{ discordName: 'Al', ashtekiName: 'dan' }];
        await this.sync.run();
        expect(this.players[0]).toEqual({ ...player('Al', 'dan', 'link'), userId: 'id-dan' });
    });

    it("keeps an organiser's link for a new year's event, unless the bot has one", async function () {
        const links = [
            { ...player('Cy', 'cyril', 'organiser'), userId: 'id-cyril' },
            { ...player('Al', 'dan', 'organiser'), userId: 'id-dan' }
        ];
        links.forEach((link) => (link._id += ' 2026'));
        this.players.push(...links);
        await this.sync.run();

        expect(this.players[2]).toEqual({
            ...player('Cy', 'cyril', 'organiser'),
            userId: 'id-cyril'
        });
        expect(this.usernames()).toEqual(['alice', undefined, 'cyril', 'cyril', 'alice']);
    });

    it('believes a linked Discord account over everything else', async function () {
        Object.assign(this.players[0], { discordId: '1', username: 'bob', linkedBy: 'organiser' });
        this.accounts.set('1', { _id: 'id-dan', username: 'dan' });
        expect((await this.sync.run()).linked).toBe(1);
        expect(this.players[0].username).toBe('dan');
        expect(this.players[0].linkedBy).toBe('discord');
        expect((await this.sync.run()).linked).toBe(0);

        // unlinking doesn't change who played
        this.accounts.clear();
        await this.sync.run();
        expect(this.players[0].username).toBe('dan');
    });

    it('keeps who a game showed a name to be for their other records', async function () {
        this.players.push({ ...player('Cy', 'cyril', 'game'), _id: 'Cy old', userId: 'id-cyril' });
        await this.sync.run();

        expect(this.players[2].username).toBe('cyril');
        expect(this.players[2].linkedBy).toBe('game');
    });

    it('does not count a round copied again for its ids as new', async function () {
        this.rounds = [{ _id: 'known', datePaired: new Date('2026-09-07'), pairings: [] }];
        expect((await this.sync.run()).rounds).toBe(0);
        expect(this.events.addLeagueRound).toHaveBeenCalledTimes(1);
    });

    it('records the results of games it missed, and who their players must be', async function () {
        // Bob is known by playing Alice, and then Cyril by playing Bob
        this.games = [
            makeGame('bc', ['bob', 'cyril'], 'cyril'),
            makeGame('ab', ['bob', 'alice'], 'bob')
        ];
        expect((await this.sync.run()).results).toBe(2);

        expect(this.usernames()).toEqual(['alice', 'bob', 'cyril']);
        expect(this.players[2].linkedBy).toBe('game');
        expect(this.matches[0].result).toEqual({
            type: 'played',
            winner: 'bob',
            bloodPoints: { winner: 25, loser: 10 },
            gameId: 'game-ab',
            at: new Date('2026-09-08T20:00:00Z')
        });
    });

    it("doesn't guess who a player is when their games disagree", async function () {
        this.matches.push(match('ab2', 'Al', 'Bob D'));
        this.games = [
            makeGame('ab', ['alice', 'bob'], 'bob'),
            makeGame('ab2', ['alice', 'dan'], 'dan')
        ];
        await this.sync.run();

        expect(this.usernames()).toEqual(['alice', undefined, undefined]);
        expect(this.matches[0].result.winner).toBe('bob');
    });

    it('looks for the games of old matches only once', async function () {
        await this.sync.run();
        await this.sync.run();
        const [[first], [second]] = this.events.findOpenMatches.calls.allArgs();

        expect(first.getTime()).toBe(0);
        expect(second.getTime()).toBeGreaterThan(Date.now() - 91 * 24 * 60 * 60 * 1000);
    });

    it('records a game as it finishes, if someone won', async function () {
        const game = { ...makeGame('ab', ['alice', 'bob'], undefined), pairingId: 'ab' };
        await this.sync.recordGame(game);
        expect(this.matches[0].result).toBeUndefined();

        await this.sync.recordGame({ ...game, winner: 'alice' });
        expect(this.matches[0].result.winner).toBe('alice');

        // the first result stands
        await this.sync.recordGame({ ...game, winner: 'bob' });
        expect(this.matches[0].result.winner).toBe('alice');
        expect(this.events.attachGame).toHaveBeenCalledOnceWith('ab', 'game-ab');
    });

    it('runs one at a time, and again after a failure', async function () {
        await Promise.all([this.sync.run(), this.sync.run()]);
        expect(this.events.index).toHaveBeenCalledTimes(1);

        this.events.index.and.rejectWith(new Error('away'));
        await expectAsync(this.sync.run()).toBeRejected();
        this.events.index.and.resolveTo();
        await expectAsync(this.sync.run()).toBeResolved();
    });
});
