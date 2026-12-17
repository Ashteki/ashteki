const { phoenixbornDamage, planOf, winPlan } = require('../../../server/game/solo/WinPlan');

const card = (name) => ({ name, argType: 'card' });
const player = (name) => ({ name, argType: 'player' });
// lookups with a get, as WinPlan uses a Map
const lookup = (entries) => ({ get: (key) => (entries.find(([k]) => k === key) || [])[1] });
const cardsByName = lookup([
    ['Cinder Spirit', { name: 'Cinder Spirit', type: 'Conjuration' }],
    ['Fire Archer', { name: 'Fire Archer', type: 'Ally' }],
    ['Final Cry', { name: 'Final Cry', type: 'Reaction Spell' }]
]);
const cardsById = lookup([
    ['aradel-summergaard', { life: 16 }],
    ['odette-diamondcrest', { life: 18 }]
]);

function replay(messages, pbs = ['aradel-summergaard', 'odette-diamondcrest'], damage = [0, 0]) {
    const pbName = (id) =>
        id === 'aradel-summergaard' ? 'Aradel Summergaard' : 'Odette Diamondcrest';
    return {
        snapshots: [
            {
                state: {
                    round: 3,
                    players: {
                        P01: {
                            name: 'P01',
                            phoenixborn: {
                                id: pbs[0],
                                name: pbName(pbs[0]),
                                tokens: { damage: damage[0] }
                            },
                            cardPiles: { deck: [{}] }
                        },
                        P02: {
                            name: 'P02',
                            phoenixborn: {
                                id: pbs[1],
                                name: pbName(pbs[1]),
                                tokens: { damage: damage[1] }
                            },
                            cardPiles: { deck: [] }
                        }
                    },
                    messages: messages.map((message) => ({ message }))
                }
            }
        ]
    };
}

describe('WinPlan', function () {
    it('puts attack damage down to the battlefield and cards played to burn', function () {
        const damage = phoenixbornDamage(
            replay([
                ['Turn 1 - ', player('P01')],
                [player('P01'), ' attacks ', card('Odette Diamondcrest'), ' with 1 units'],
                ['> Resolving attack from ', card('Cinder Spirit')],
                [card('Odette Diamondcrest'), ' receives ', 3, ' damage'],
                [player('P01'), ' uses ', card('Cinder Spirit'), ' to increase its attack'],
                [card('Odette Diamondcrest'), ' receives ', 1, ' damage'],
                ['Turn 2 - ', player('P02')],
                [player('P01'), ' plays ', card('Final Cry'), ' to deal 2 damage'],
                [card('Odette Diamondcrest'), ' receives ', 2, ' damage'],
                [player('P01'), ' uses ', card('Fire Archer'), ' to deal 1 damage'],
                [card('Odette Diamondcrest'), ' receives ', 1, ' damage'],
                [card('Odette Diamondcrest'), ' receives ', 1, ' fatigue damage']
            ]),
            cardsByName
        );
        expect(damage.P02.battlefield).toBe(4);
        expect(damage.P02.burn).toBe(3);
        expect(damage.P02.fatigue).toBe(1);
        expect(damage.P02.sources).toEqual({ 'Final Cry': 2, 'Fire Archer': 1 });
        expect(damage.P01.battlefield + damage.P01.burn).toBe(0);
    });

    it("keeps damage a player deals their own phoenixborn apart from the opponent's", function () {
        const damage = phoenixbornDamage(
            replay([
                ['Turn 1 - ', player('P02')],
                [player('P02'), ' uses ', card('Odette Diamondcrest'), ' to deal damage'],
                [card('Odette Diamondcrest'), ' receives ', 2, ' damage']
            ]),
            cardsByName
        );
        expect(damage.P02.self).toBe(2);
        expect(damage.P02.burn).toBe(0);
    });

    it('in a mirror match, puts a hit on the defender or on the opponent of the burn player', function () {
        const damage = phoenixbornDamage(
            replay(
                [
                    ['Turn 1 - ', player('P01')],
                    [player('P01'), ' attacks ', card('Aradel Summergaard'), ' with 1 units'],
                    ['> Resolving attack from ', card('Cinder Spirit')],
                    [card('Aradel Summergaard'), ' receives ', 3, ' damage'],
                    ['Turn 2 - ', player('P02')],
                    [player('P02'), ' plays ', card('Final Cry'), ' to deal 2 damage'],
                    [card('Aradel Summergaard'), ' receives ', 2, ' damage']
                ],
                ['aradel-summergaard', 'aradel-summergaard']
            ),
            cardsByName
        );
        expect(damage.P02.battlefield).toBe(3);
        expect(damage.P01.burn).toBe(2);
        expect(damage.unresolved).toBe(0);
    });

    it('names one plan for three quarters of the damage, otherwise a mix', function () {
        const plan = (battlefield, burn, fatigue) =>
            planOf({ battlefield, burn, fatigue, self: 0, unknown: 0 });
        expect(plan(15, 3, 0).plan).toBe('battlefield');
        expect(plan(2, 14, 0).plan).toBe('burn');
        expect(plan(8, 10, 0)).toEqual({ plan: 'mixed', parts: ['battlefield', 'burn'] });
        expect(plan(10, 2, 6)).toEqual({ plan: 'mixed', parts: ['battlefield', 'fatigue'] });
    });

    it('says how the game ended and what won it', function () {
        const result = winPlan(
            replay(
                [
                    ['Turn 1 - ', player('P01')],
                    [player('P01'), ' plays ', card('Final Cry'), ' to deal 2 damage'],
                    [card('Odette Diamondcrest'), ' receives ', 18, ' damage']
                ],
                undefined,
                [0, 18]
            ),
            'P01',
            cardsByName,
            cardsById
        );
        expect(result.loser).toBe('P02');
        expect(result.ended).toBe('destroyed');
        expect(result.plan).toBe('burn');
    });
});
