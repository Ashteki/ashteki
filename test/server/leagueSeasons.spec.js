const { choosePeriod, leaguePage } = require('../../server/leagueSeasons');

const now = new Date('2026-12-28T12:00:00Z');

function round(date, ...pairings) {
    return {
        datePaired: new Date(date),
        pairings: pairings.map(([id, player1, player2, ashtekiP1, ashtekiP2]) => ({
            id,
            bye: player2 === 'BYE',
            player1,
            player2,
            ashtekiP1,
            ashtekiP2
        }))
    };
}

function game(gameId, date, pairingId, names, winner, more) {
    return {
        gameId,
        startedAt: new Date(date),
        finishedAt: new Date(new Date(date).getTime() + 1000),
        players: names.map((name) => ({ name, deck: 'pb of ' + name })),
        winner,
        winReason: 'damage',
        saveReplay: true,
        pairing: pairingId ? { id: pairingId } : null,
        ...more
    };
}

function page(tag, rounds, games, query = {}) {
    return leaguePage(tag, rounds, games, choosePeriod(tag, rounds, query, now));
}

describe('league pages', function () {
    describe('the period', function () {
        beforeEach(function () {
            this.rounds = [round('2025-10-01'), round('2026-01-13'), round('2026-10-05')];
        });

        it('is the latest year with rounds for the phoenix league', function () {
            const later = new Date('2027-01-02');
            const period = choosePeriod('phx', this.rounds, {}, later);

            expect(period.year).toBe(2026);
            expect(period.years).toEqual([2026, 2025]);
        });

        it('is the year asked for, if the league has it', function () {
            expect(choosePeriod('phx', this.rounds, { year: '2025' }, now).year).toBe(2025);
            expect(choosePeriod('phx', this.rounds, { year: '1999' }, now).year).toBe(2026);
            expect(choosePeriod('phx', this.rounds, { year: ['x'] }, now).year).toBe(2026);
        });

        it('is this calendar month for the first five league, unless asked', function () {
            const period = choosePeriod('ffl', this.rounds, {}, now);

            expect(period.months).toBe('this');
            expect(period.from).toEqual(new Date('2026-12-01'));
            expect(choosePeriod('ffl', this.rounds, { months: '3' }, now).from).toEqual(
                new Date('2026-09-28T12:00:00Z')
            );
            expect(choosePeriod('ffl', this.rounds, { months: '12' }, now).months).toBe(12);
            expect(choosePeriod('ffl', this.rounds, { months: '0' }, now).from.getTime()).toBe(0);
            expect(choosePeriod('ffl', this.rounds, { months: '7' }, now).months).toBe('this');
        });

        it('can be this calendar month or the last one for the first five league', function () {
            const thisMonth = choosePeriod('ffl', this.rounds, { months: 'this' }, now);
            const inJanuary = new Date('2027-01-31T12:00:00Z');
            const lastMonth = choosePeriod('ffl', this.rounds, { months: 'last' }, inJanuary);

            expect(thisMonth.months).toBe('this');
            expect(thisMonth.from).toEqual(new Date('2026-12-01'));
            expect(lastMonth.months).toBe('last');
            expect(lastMonth.from).toEqual(new Date('2026-12-01'));
            expect(lastMonth.end).toEqual(new Date('2027-01-01'));
        });

        it('manages a league without rounds', function () {
            expect(page('phx', [], []).rounds).toEqual([]);
            expect(page('phx', [], []).event.year).toBe(2026);
        });
    });

    it('shows the newest round first, numbered from the start of the year', function () {
        const rounds = [
            round('2026-01-20', ['c', 'A', 'B']),
            round('2025-12-20', ['a', 'A', 'B']),
            round('2026-01-13', ['b', 'A', 'B'])
        ];

        expect(page('phx', rounds, []).rounds.map((r) => r.number)).toEqual([2, 1]);
        expect(page('ffl', rounds, [], { months: '0' }).rounds.map((r) => r.number)).toEqual([
            3, 2, 1
        ]);
    });

    it("shows the game that gave a match its recorded result, if it isn't the first", function () {
        const rounds = [round('2026-09-07', ['p', 'A', 'B'])];
        rounds[0].pairings[0].result = { gameId: 'second' };
        const games = [
            game('first', '2026-09-08', 'p', ['A', 'B'], 'A'),
            game('second', '2026-09-09', 'p', ['A', 'B'], 'B')
        ];
        const result = page('phx', rounds, games);

        expect(result.games.map((g) => g.gameId)).toEqual(['second']);
        expect(result.rounds[0].matches[0].gameId).toBe('second');
    });

    it("has the result of a match, its players in the pairing's order", function () {
        const rounds = [round('2026-09-07', ['p', 'Al', 'Bob D', undefined, 'Bob'])];
        const games = [game('g', '2026-09-08', 'p', ['bob', 'alice'], 'bob')];
        const result = page('phx', rounds, games);

        expect(result.rounds[0].matches).toEqual([
            {
                bye: false,
                players: [
                    { name: 'alice', phoenixborn: 'pb of alice' },
                    { name: 'bob', phoenixborn: 'pb of bob' }
                ],
                gameId: 'g'
            }
        ]);
        expect(result.games[0]).toEqual(
            jasmine.objectContaining({ gameId: 'g', round: 1, winner: 'bob', hasReplay: true })
        );
    });

    it("offers the games that could be a match's, though they weren't started from it", function () {
        const names = ['bob', 'alice'];
        const paired = ['p', 'Al', 'Bob', 'alice'];
        const linkable = (game, result) => {
            const rounds = [round('2026-09-07', paired)];
            rounds[0].pairings[0].result = result;
            const [match] = page('phx', rounds, [game]).rounds[0].matches;
            return match.linkable?.map((g) => [match.id, g.gameId, g.winner]);
        };
        const good = game('g', '2026-09-20', null, names, 'bob');

        expect(linkable(good)).toEqual([['p', 'g', 'bob']]);
        const [match] = page(
            'phx',
            [round('2026-09-07', paired)],
            [{ ...good, name: "bob's game" }]
        ).rounds[0].matches;
        expect(match.linkable[0].name).toBe("bob's game");
        expect(linkable(good, { type: 'noresult' })).toBeUndefined();
        expect(linkable({ ...good, pairing: { id: 'other' } })).toBeUndefined();
        expect(linkable(game('g', '2026-09-06', null, names, 'bob'))).toBeUndefined();
        expect(linkable(game('g', '2026-09-22', null, names, 'bob'))).toBeUndefined();
        expect(linkable(game('g', '2026-09-08', null, ['bob', 'cy'], 'bob'))).toBeUndefined();
        expect(linkable(game('g', '2026-09-08', null, names, undefined))).toBeUndefined();
        // Al is alice, not the user who is called al
        expect(linkable(game('g', '2026-09-08', null, ['bob', 'al'], 'bob'))).toBeUndefined();
    });

    it('names the players of a match without a result, and byes', function () {
        const rounds = [round('2026-09-07', ['p', 'Al', 'Bob D', 'alice'], ['q', 'Cy', 'BYE'])];
        const [match, bye] = page('phx', rounds, []).rounds[0].matches;

        expect(match.players.map((p) => p.name)).toEqual(['alice', 'Bob D']);
        expect(match.gameId).toBeUndefined();
        expect(bye.bye).toBe(true);
        expect(bye.players.map((p) => p.name)).toEqual(['Cy']);
    });

    it("leaves out a round paired again straight away, unless it's been played", function () {
        const rounds = [
            round('2026-09-07T10:00:00Z', ['a', 'A', 'B']),
            round('2026-09-07T10:01:00Z', ['b', 'A', 'B'])
        ];
        const games = [game('g', '2026-09-08', 'a', ['A', 'B'], 'A')];

        expect(page('phx', rounds, []).rounds.length).toBe(1);
        expect(page('phx', rounds, games).rounds.length).toBe(2);
    });

    it('marks the rounds whose matches can still be played', function () {
        const rounds = ['2026-09-01', '2026-09-08', '2026-09-15'].map((date) => round(date));

        expect(page('phx', rounds, []).rounds.map((r) => r.playable)).toEqual([true, true, false]);
    });

    it('puts a game played in January in the year its round was paired', function () {
        const rounds = [
            round('2025-12-20', ['old', 'A', 'B']),
            round('2026-01-13', ['new', 'A', 'B'])
        ];
        const games = [
            game('late', '2026-01-02', 'old', ['A', 'B'], 'A'),
            game('unpaired', '2026-01-03', null, ['A', 'B'], 'B')
        ];
        const ids = (year) => page('phx', rounds, games, { year }).games.map((g) => g.gameId);

        expect(ids('2025')).toEqual(['late']);
        expect(ids('2026')).toEqual(['unpaired']);
    });

    it('counts wins and games, a pairing only once', function () {
        const rounds = [round('2026-09-07', ['p', 'A', 'B'])];
        const games = [
            game('again', '2026-09-10', 'p', ['A', 'B'], 'B'),
            game('first', '2026-09-08', 'p', ['A', 'B'], 'A'),
            game('unpaired', '2026-09-09', null, ['C', 'A'], 'A')
        ];
        const result = page('phx', rounds, games);

        expect(result.games.map((g) => g.gameId)).toEqual(['unpaired', 'first']);
        expect(result.standings).toEqual([
            { name: 'A', played: 2, wins: 2 },
            { name: 'B', played: 1, wins: 0 },
            { name: 'C', played: 1, wins: 0 }
        ]);
    });

    it('puts who played most first in FFL, whoever won', function () {
        const games = [
            game('g1', '2026-12-01', null, ['C', 'A'], 'A'),
            game('g2', '2026-12-02', null, ['C', 'B'], 'B'),
            game('g3', '2026-12-03', null, ['D', 'B'], 'D')
        ];
        const names = (tag) => page(tag, [], games).standings.map(({ name }) => name);

        expect(names('ffl')).toEqual(['B', 'C', 'A', 'D']);
        expect(names('phx')).toEqual(['A', 'D', 'B', 'C']);
    });

    it('counts the games played last month, and has the later ones of its rounds', function () {
        const rounds = [
            round('2026-10-26', ['oct', 'A', 'B']),
            round('2026-11-23', ['nov', 'A', 'B']),
            round('2026-12-07', ['dec', 'A', 'B'])
        ];
        const games = [
            game('g1', '2026-11-02', 'oct', ['A', 'B'], 'A'),
            game('g2', '2026-12-01', 'nov', ['A', 'B'], 'B'),
            game('g3', '2026-12-08', 'dec', ['A', 'B'], 'B')
        ];
        const result = page('ffl', rounds, games, { months: 'last' });

        expect(result.rounds.map((r) => r.number)).toEqual([2]);
        expect(result.rounds[0].matches[0].gameId).toBe('g2');
        expect(result.games.map((g) => g.gameId)).toEqual(['g1']);
        expect(result.laterGames.map((g) => g.gameId)).toEqual(['g2', 'g3']);
        expect(result.standings).toEqual([
            { name: 'A', played: 1, wins: 1 },
            { name: 'B', played: 1, wins: 0 }
        ]);
    });

    it('finds the winner of an old game that names the Phoenixborn', function () {
        const games = [game('g', '2026-09-08', null, ['A', 'B'], 'pb of B')];

        expect(page('phx', [], games).games[0].winner).toBe('B');
    });
});
