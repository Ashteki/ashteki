describe('gameReport', function () {
    let gameReport, cardValues, situationOf, messageText;

    beforeAll(async function () {
        ({ gameReport, cardValues, situationOf, messageText } =
            await import('../../client/gameReport.mjs'));
    });

    const cards = {
        knight: { stub: 'knight', type: 'Ally', magicCost: { basic: 1, 'divine:class': 2 } },
        root: { stub: 'root', type: 'Alteration Spell', magicCost: { basic: 1 } },
        'summon-bear': {
            stub: 'summon-bear',
            type: 'Ready Spell',
            magicCost: { 'natural:power': 1 },
            effectMagicCost: { basic: 1, 'natural:class': 1 },
            conjurations: [{ stub: 'bear' }]
        },
        bear: { stub: 'bear', type: 'Conjuration' }
    };

    const unit = (id, uuid, more = {}) => ({
        id,
        uuid,
        index: uuid,
        name: id,
        upgrades: [],
        ...more
    });

    // a player with 10 dice, of which some are ready
    const player = (name, { damage = 0, dice = 10, units = [], active = false } = {}) => ({
        name,
        activePlayer: active,
        phoenixborn: {
            id: `${name}-pb`,
            uuid: `${name}-pb`,
            index: 0,
            name: `${name} PB`,
            life: 15,
            damage,
            drowningLevel: 0
        },
        dice: Array.from({ length: 10 }, (_, i) => ({ exhausted: i >= dice })),
        cardPiles: { cardsInPlay: units },
        totalDiceSpend: 10 - dice,
        totalCardsPlayed: 1,
        medCount: 0
    });

    const alert = (type, text) => ({ message: { alert: { type, message: [text] } } });
    const round = (n) => alert('startofround', `Round ${n}`);
    const turn = (n, name) => alert('startofturn', `Turn ${n} - ${name}`);
    const line = (text) => ({ message: [text] });
    const cardArg = ({ id, index, name = id }) => ({ id, index, name, argType: 'card' });
    const pb = (name) => ({ id: `${name}-pb`, index: 0, name: `${name} PB` });
    const receives = (card, amount) => ({
        message: [cardArg(card), ' receives ', amount, ' damage']
    });
    const deals = (name, card, amount, ...targets) => ({
        message: [
            { name, argType: 'nonAvatarPlayer' },
            ' uses ',
            cardArg(card),
            ' to ',
            { message: [`deal ${amount} damage to `, { message: targets.map(cardArg) }] }
        ]
    });

    // Builds a replay of full states; each step's messages are added to those before
    const replayOf = (steps) => {
        let messages = [];
        return steps.map(({ tag, ann, bob, log = [], ...state }) => {
            messages = [...messages, ...log];
            return {
                tag,
                state: {
                    round: 1,
                    currentPhase: 'playerturns',
                    attack: null,
                    messages,
                    players: { ann: player('ann', ann), bob: player('bob', bob) },
                    ...state
                }
            };
        });
    };

    const bear = unit('bear', 'b1');
    const knight = unit('knight', 'k1');
    // of an attack by knights on ann's Phoenixborn, where her bear blocks one
    // (the other, k2, isn't in bob's units, so it has no name)
    const battles = [
        { attacker: 'k1', target: 'ann-pb' },
        { attacker: 'k2', target: 'ann-pb', guard: 'b1' }
    ];
    const steps = [
        { tag: 'prepare', currentPhase: 'prepare', bob: { active: true }, log: [round(1)] },
        { tag: 'begin-turn', bob: { active: true }, log: [turn(1, 'bob')] },
        { tag: 'ability', bob: { active: true, dice: 7, units: [knight] } },
        {
            tag: 'begin-turn',
            ann: { active: true },
            bob: { dice: 7, units: [knight] },
            log: [turn(1, 'ann')]
        },
        {
            tag: 'ability',
            ann: { active: true, dice: 8, units: [bear] },
            bob: { dice: 7, units: [knight] },
            log: [line(': ann uses Summon Bear')]
        },
        // the damage of the turn before is first seen in this step
        {
            tag: 'begin-turn',
            ann: { dice: 8, units: [bear], damage: 1 },
            bob: { active: true, dice: 7, units: [knight] },
            log: [turn(2, 'bob')]
        },
        {
            tag: 'attackers-declared',
            ann: { dice: 8, units: [bear], damage: 1 },
            bob: { active: true, dice: 7, units: [knight] },
            attack: { battles }
        },
        {
            tag: 'defenders-declared',
            ann: { dice: 8, units: [bear], damage: 1 },
            bob: { active: true, dice: 7, units: [knight] },
            attack: { battles }
        },
        {
            tag: 'battle-resolved',
            ann: { dice: 8, damage: 4 },
            bob: { active: true, dice: 7, units: [knight] },
            attack: { battles },
            log: [receives(pb('ann'), 3), receives(bear, 2)]
        },
        // the round ends: dice are readied, then fatigue
        {
            tag: 'update',
            currentPhase: 'recovery',
            ann: { damage: 4 },
            bob: { active: true, units: [knight] }
        },
        {
            tag: 'prepare',
            round: 2,
            currentPhase: 'prepare',
            ann: { damage: 4, active: true },
            bob: { units: [knight] },
            log: [round(2)]
        },
        {
            tag: 'update',
            round: 2,
            currentPhase: 'prepare',
            ann: { damage: 6, active: true },
            bob: { units: [knight] },
            log: [line('ann PB receives 2 fatigue damage')]
        },
        {
            tag: 'begin-turn',
            round: 2,
            ann: { damage: 6, active: true },
            bob: { units: [knight] },
            log: [turn(1, 'ann')]
        },
        {
            tag: 'end',
            round: 2,
            winner: 'bob',
            ann: { damage: 6, active: true },
            bob: { units: [knight] },
            log: [alert('info', 'ann concedes')]
        }
    ];

    describe('of a game', function () {
        beforeEach(function () {
            this.report = gameReport(replayOf(steps), cards);
        });

        it('puts the player who went first in the game first', function () {
            expect(this.report.players.map((p) => p.name)).toEqual(['bob', 'ann']);
        });

        it('has a column for both players’ turns, and the start of a round with fatigue', function () {
            expect(this.report.turns.map((t) => t.label)).toEqual([
                'R1.1',
                'R1.2',
                'R2 start',
                'R2.1'
            ]);
        });

        it('has the life, dice and battlefield value at the end of each turn', function () {
            const [first, second] = this.report.turns;
            expect(first.life).toEqual([15, 14]);
            expect(first.dice).toEqual([7, 8]);
            expect(first.board).toEqual([3, 2]);
            expect(first.advantage).toBe(0);
            // before the recovery phase readied the dice
            expect(second.dice).toEqual([7, 8]);
            expect(second.board).toEqual([3, 0]);
            expect(second.swing).toBe(2);
            expect(second.isSwing).toBe(true);
        });

        it('counts damage by attacks, effects and fatigue', function () {
            const [bob, ann] = this.report.players;
            expect(this.report.turns.map((t) => t.damage)).toEqual([
                [1, 0],
                [3, 0],
                [2, 0],
                [0, 0]
            ]);
            expect(bob.damage).toBe(6);
            expect(bob.attackDamage).toBe(3);
            expect(ann.fatigue).toBe(2);
            expect(ann.finalLife).toBe(9);
        });

        it('counts the attacks, and the units played, lost and carried over', function () {
            const [bob, ann] = this.report.players;
            expect(this.report.turns[1].attacks).toEqual([
                { player: 0, units: ['knight', 'a unit'] }
            ]);
            expect(bob.attacks).toBe(1);
            expect(bob.played).toBe(3);
            expect(bob.carried).toBe(3);
            expect(ann.played).toBe(2);
            expect(ann.lostToAttacks).toBe(2);
            expect(ann.lostToEffects).toBe(0);
        });

        it('has the log of each turn and the result', function () {
            expect(this.report.turns[0].log).toEqual([
                'Turn 1 - bob',
                'Turn 1 - ann',
                'ann uses Summon Bear'
            ]);
            expect(this.report.result).toEqual({ winner: 0, round: 2, turn: 1, conceded: true });
        });
    });

    describe('of damage during an attack', function () {
        // bob's knight attacks; each step is ann's and bob's damage and units, and the log
        const attackReport = (battle, ...after) => {
            const attack = { battles: [{ attacker: 'k1', target: 'ann-pb', ...battle }] };
            const both = { ann: { units: [bear] }, bob: { active: true, units: [knight] } };
            return gameReport(
                replayOf([
                    { tag: 'prepare', ...both, log: [round(1)] },
                    { tag: 'begin-turn', ...both, log: [turn(1, 'bob')] },
                    ...after.map(([tag, ann, bob, ...log]) => ({
                        tag,
                        attack,
                        ann: { units: [bear], ...ann },
                        bob: { active: true, units: [knight], ...bob },
                        log
                    }))
                ]),
                cards
            ).players;
        };
        const spell = { id: 'spell', index: 0 };

        it('does not count effects before the fights, on either side', function () {
            const [bob, ann] = attackReport(
                {},
                [
                    'ability',
                    { damage: 1 },
                    { damage: 2 },
                    deals('ann', spell, 2, pb('bob')),
                    receives(pb('bob'), 2),
                    // the log doesn't always say what a card's effect does
                    receives(pb('ann'), 1)
                ],
                ['defenders-declared', { damage: 1 }, { damage: 2 }],
                ['battle-resolved', { damage: 4 }, { damage: 2 }, receives(pb('ann'), 3)]
            );
            expect(ann.damage).toBe(2);
            expect(ann.attackDamage).toBe(0);
            expect(bob.damage).toBe(4);
            expect(bob.attackDamage).toBe(3);
        });

        it('tells a fight from an effect in the same step', function () {
            const [bob, ann] = attackReport(
                {},
                ['defenders-declared', {}, {}],
                [
                    'battle-resolved',
                    { damage: 4 },
                    { damage: 2 },
                    deals('bob', spell, 1, pb('ann')),
                    receives(pb('ann'), 1),
                    receives(pb('ann'), 3),
                    deals('ann', spell, 2, pb('bob')),
                    receives(pb('bob'), 2)
                ]
            );
            expect(bob.damage).toBe(4);
            expect(bob.attackDamage).toBe(3);
            expect(ann.damage).toBe(2);
            expect(ann.attackDamage).toBe(0);
        });

        it('does not count a Phoenixborn whose unit blocks the attack', function () {
            const [bob] = attackReport(
                { guard: 'b1' },
                ['defenders-declared', {}, {}],
                ['battle-resolved', { damage: 1 }, {}, receives(bear, 1), receives(pb('ann'), 1)]
            );
            expect(bob.damage).toBe(1);
            expect(bob.attackDamage).toBe(0);
        });

        it('counts a Phoenixborn that guards a unit', function () {
            const [bob] = attackReport(
                { target: 'b1', guard: 'ann-pb' },
                ['defenders-declared', {}, {}],
                ['battle-resolved', { damage: 3 }, {}, receives(pb('ann'), 3)]
            );
            expect(bob.attackDamage).toBe(3);
        });

        it('counts a unit destroyed by an effect as lost to effects', function () {
            const [bob, ann] = attackReport(
                { target: 'b1' },
                ['defenders-declared', {}, {}],
                [
                    'battle-resolved',
                    { units: [] },
                    { units: [] },
                    receives(bear, 3),
                    deals('ann', spell, 3, knight),
                    receives(knight, 3)
                ]
            );
            expect(ann.lostToAttacks).toBe(2);
            expect(ann.lostToEffects).toBe(0);
            expect(bob.lostToAttacks).toBe(0);
            expect(bob.lostToEffects).toBe(3);
        });
    });

    it('is the same from a replay of deltas, which it leaves unchanged', function () {
        const { packReplay, unpackReplay } = require('../../server/replayFormat');
        const StateDiffer = require('../../server/gamenode/StateDiffer');
        const states = replayOf(steps);
        const differ = new StateDiffer();
        const packed = states.map(({ tag, state }) => {
            const update = differ.next('g', state);
            return JSON.stringify({ tag, state: update?.full, delta: update?.delta });
        });
        const replay = unpackReplay(packReplay('g', packed));
        const before = JSON.stringify(replay);

        expect(gameReport(replay, cards)).toEqual(gameReport(states, cards));
        expect(JSON.stringify(replay)).toBe(before);
    });

    it('is null for a Chimera game or a replay with no turns', function () {
        const chimera = replayOf(steps);
        chimera.forEach((step) => (step.state.isChimera = true));
        expect(gameReport(chimera, cards)).toBeNull();
        expect(gameReport(replayOf(steps.slice(0, 1)), cards)).toBeNull();
        expect(gameReport([], cards)).toBeNull();
    });

    it('counts an alteration the opponent played against its unit', function () {
        const altered = (controlled) =>
            gameReport(
                replayOf([
                    { tag: 'prepare', ann: { active: true }, log: [round(1)] },
                    {
                        tag: 'ability',
                        ann: {
                            active: true,
                            units: [unit('bear', 'b1', { upgrades: [{ id: 'root', controlled }] })]
                        },
                        log: [turn(1, 'ann')]
                    }
                ]),
                cards
            ).turns[0].board[0];

        expect(altered(false)).toBe(3);
        expect(altered(true)).toBe(1);
    });

    it('names the situation', function () {
        const at = (life, diceAdvantage, boardAdvantage) =>
            situationOf({ life, diceAdvantage, boardAdvantage });

        expect(at([10, 10], 0, 0)).toEqual({ label: 'Parity', leader: null });
        expect(at([10, 12], 0, 0)).toEqual({ label: 'Comfortable parity', leader: 1 });
        expect(at([10, 10], 1, -1)).toEqual({ label: 'Split', leader: null });
        expect(at([10, 10], 1, 1).label).toBe('Dominant position');
        expect(at([10, 10], 0, -1)).toEqual({
            label: 'Committed advantage',
            leader: 1,
            compensated: false
        });
        expect(at([4, 10], 2, 0)).toEqual({
            label: 'Unrealized advantage',
            leader: 0,
            compensated: true
        });
        expect(at([10, 4], 0, -1).compensated).toBe(true);
    });

    it('reads a message as text, without its action icons', function () {
        expect(
            messageText([
                { argType: 'actions', main: true },
                { message: [{ name: 'natural power die', argType: 'die' }] },
                ': ',
                { name: 'ann', argType: 'nonAvatarPlayer' },
                ' draws ',
                2
            ])
        ).toBe('natural power die: ann draws 2');
    });

    it('has a value for every conjuration a player can make', function () {
        const all = Object.fromEntries(
            require('../../server/services/CardDataLoader')
                .loadCards()
                .map((card) => [card.stub, card])
        );
        const values = cardValues(all);
        const makers = Object.values(all).filter(
            (card) => !['Chimera', 'Aspect', 'Behaviour', 'Dragonborn'].includes(card.type)
        );
        const missing = makers
            .flatMap((card) => card.conjurations || [])
            .map(({ stub }) => stub)
            .filter((stub) => !values[stub]);

        expect([...new Set(missing)]).toEqual([]);
        expect(values['frostback-bear']).toBe(2);
        expect(values.fallen).toBe(1);
    });
});
