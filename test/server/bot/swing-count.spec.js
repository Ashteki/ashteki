const { swingCount, summarise } = require('../../../server/game/solo/SwingCount');

describe('SwingCount', function () {
    const cards = {
        'pb-a': { life: 10 },
        'pb-b': { life: 10 },
        brute: { attack: 6, life: 3, recover: 0 },
        wall: { attack: 0, life: 4, recover: 0 }
    };

    // a snapshot: round, who is active, who went first this round, each side's pb damage and
    // units ([id, damage, exhausted])
    const snap = (tag, round, active, first, a, b) => ({
        tag,
        state: {
            round,
            players: {
                A: player('pb-a', active === 'A', first === 'A', a),
                B: player('pb-b', active === 'B', first === 'B', b)
            }
        }
    });
    const player = (pb, activePlayer, firstPlayer, { damage = 0, units = [] }) => ({
        activePlayer,
        firstPlayer,
        phoenixborn: { id: pb, tokens: { damage } },
        cardPiles: {
            cardsInPlay: units.map(([id, dmg = 0, exhausted = false]) => ({
                id,
                type: 'Ally',
                tokens: { damage: dmg, exhaustion: exhausted ? 1 : 0 }
            }))
        }
    });

    it('finds a top-of-round swing the threat model saw coming', function () {
        // round 1: B goes first; A, at 4 life, faces two brutes that will be ready next round
        const brutes = {
            units: [
                ['brute', 0, true],
                ['brute', 0, true]
            ]
        };
        const snapshots = [
            snap('begin-turn', 1, 'B', 'B', { damage: 6 }, brutes),
            snap('begin-turn', 1, 'A', 'B', { damage: 6 }, brutes),
            // round 2: A, this round's second player, goes first and survives
            snap('begin-turn', 2, 'A', 'A', { damage: 6 }, brutes),
            snap('end', 2, 'A', 'A', { damage: 6 }, brutes)
        ];
        const result = swingCount(snapshots, cards);
        // nobody died: no winner, so the game is left out
        expect(result).toBeNull();
    });

    it('counts the loser dying before its first turn of the final round', function () {
        const brutes = {
            units: [
                ['brute', 0, true],
                ['brute', 0, true]
            ]
        };
        const snapshots = [
            // round 1: A went first, so B goes first in round 2
            snap('begin-turn', 1, 'A', 'A', { damage: 6 }, brutes),
            snap('begin-turn', 1, 'B', 'A', { damage: 6 }, brutes),
            snap('begin-turn', 2, 'B', 'B', { damage: 6 }, brutes),
            snap('end', 2, 'B', 'B', { damage: 10 }, brutes)
        ];
        const result = swingCount(snapshots, cards);
        expect(result.loser).toBe('A');
        expect(result.topSwing).toBe(true);
        expect(result.lastChance.round).toBe(1);
        expect(result.lastChance.opponentFirstNext).toBe(true);
        // two ready brutes next round, 12 damage against 4 life
        expect(result.lastChance.threat.damage).toBe(12);
        expect(result.lastChance.threat.lethal).toBe(true);

        const summary = summarise([result]);
        expect(summary.topSwings).toBe(1);
        expect(summary.foreseen).toBe(1);
        expect(summary.lethalExposures).toBe(1);
        expect(summary.exposuresDied).toBe(1);
    });

    it('sees a blocker that would stop the swing', function () {
        const snapshots = [
            snap(
                'begin-turn',
                1,
                'A',
                'A',
                { damage: 6, units: [['wall']] },
                {
                    units: [['brute', 0, true]]
                }
            ),
            snap(
                'begin-turn',
                2,
                'B',
                'B',
                { damage: 6, units: [['wall']] },
                {
                    units: [['brute']]
                }
            ),
            snap('end', 2, 'B', 'B', { damage: 10 }, { units: [['brute']] })
        ];
        const result = swingCount(snapshots, cards);
        // the wall chumps the brute: no damage expected through
        expect(result.lastChance.threat.damage).toBe(0);
        expect(result.lastChance.threat.lethal).toBe(false);
    });

    it('leaves out a game with no winner', function () {
        const snapshots = [snap('begin-turn', 1, 'A', 'A', {}, {})];
        expect(swingCount(snapshots, cards)).toBeNull();
    });
});
