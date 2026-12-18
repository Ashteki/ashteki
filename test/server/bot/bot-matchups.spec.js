const BotMatchups = require('../../../server/game/solo/BotMatchups');

describe('Bot matchups', function () {
    beforeEach(function () {
        this.decks = [
            { precon_id: 1, name: 'A' },
            { precon_id: 2, name: 'B' },
            { precon_id: 3, name: 'C' }
        ];
    });

    it('finds a deck by name or precon_id, and refuses an unknown one', function () {
        expect(BotMatchups.findDeck(this.decks, 'B').precon_id).toBe(2);
        expect(BotMatchups.findDeck(this.decks, 3).name).toBe('C');
        expect(BotMatchups.findDeck(this.decks, '3').name).toBe('C');
        expect(() => BotMatchups.findDeck(this.decks, 'Z')).toThrowError(/Z/);
    });

    it('keeps the close matchups, those whose winner depends on play', function () {
        const matchups = {
            'A vs B': { played: 10, won: 5 },
            'A vs C': { played: 10, won: 2 },
            'B vs C': { played: 10, won: 9 },
            'A vs D': { played: 10, won: 1 },
            'B vs D': { played: 0, won: 0 }
        };
        expect(BotMatchups.closePairs(matchups)).toEqual([
            ['A', 'B'],
            ['A', 'C']
        ]);
        expect(BotMatchups.closePairs(matchups, 0.3, 0.7)).toEqual([['A', 'B']]);
    });

    it('pairs every deck with every other deck once', function () {
        const pairs = BotMatchups.roundRobin(this.decks).map((p) => p.map((d) => d.name).join(''));
        expect(pairs).toEqual(['AB', 'AC', 'BC']);
    });

    it('plays each pair from both seats, repeat times each', function () {
        const games = BotMatchups.schedule([[this.decks[0], this.decks[1]]], 2);
        expect(games.map((g) => g.deck1.name + g.deck2.name)).toEqual(['AB', 'BA', 'AB', 'BA']);
        expect(games.every((g) => g.firstPlayer === 'bot1')).toBe(true);
    });

    it('tallies wins by deck and by matchup, whatever the seat', function () {
        const result = (bot1, bot2, winner) => ({ decks: { bot1, bot2 }, winner });
        const { decks, matchups } = BotMatchups.summarise([
            result('A', 'B', 'bot1'),
            result('B', 'A', 'bot2'),
            result('B', 'A', 'bot1'),
            result('A', 'B', null)
        ]);

        expect(decks.get('A')).toEqual({ played: 4, won: 2 });
        expect(decks.get('B')).toEqual({ played: 4, won: 1 });
        expect(matchups.get('A vs B')).toEqual({ played: 4, won: 2 });
    });

    it('gives the same sequence for the same seed', function () {
        const run = (seed) => {
            const random = BotMatchups.seededRandom(seed);
            return [random(), random(), random()];
        };

        expect(run(1)).toEqual(run(1));
        expect(run(1)).not.toEqual(run(2));
        expect(run(1).every((n) => n >= 0 && n < 1)).toBe(true);
    });
});
