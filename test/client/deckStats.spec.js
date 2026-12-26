describe('deckStats', function () {
    let deckStats, powerHunger;

    beforeAll(async function () {
        ({ deckStats, powerHunger } = await import('../../client/Components/Decks/deckStats.mjs'));
    });

    const entry = (name, count, magicCost, extra = {}, ff = undefined) => ({
        id: name,
        count,
        ff,
        card: { name, type: 'Ally', magicCost, ...extra }
    });
    const spell = (name, magicCost, effectMagicCost) =>
        entry(name, 1, magicCost, { type: 'Ready Spell', effectMagicCost }, true);

    // 25 cards besides the first five, costing 28 dice: the wiki article's example
    const exampleDeck = () => ({
        cards: [
            spell('Gilder', undefined, { 'natural:class': 1 }),
            spell('Cobra', { 'charm:class': 1 }, { 'charm:class': 1 }),
            spell('Monk', undefined, { 'natural:power': 1 }),
            spell('Water Blast', undefined, { 'natural:class': 1 }),
            entry('Druid', 3, { 'sympathy:class': 2, basic: 1 }, {}, true),
            entry('Free', 5, undefined),
            entry('Charm', 10, { 'charm:class': 1 }),
            entry('Parallel', 2, { 'charm:class / time:class': 1 }),
            entry('Dear', 2, { 'sympathy:class': 2, basic: 2 }),
            entry('Basic', 2, { basic: 1 }),
            entry('Free too', 2, {})
        ],
        dicepool: [
            { magic: 'charm', count: 4 },
            { magic: 'natural', count: 4 },
            { magic: 'divine', count: 2 }
        ]
    });

    it('adds up playing the first five and using its ready spells in round one', function () {
        expect(deckStats(exampleDeck()).roundOne).toEqual({
            play: 4,
            use: 4,
            phoenixborn: 0,
            total: 8
        });
    });

    it('costs a later round from the other cards and the first five ready spells', function () {
        const stats = deckStats(exampleDeck());

        expect(stats.drawnCount).toBe(25);
        expect(stats.averageCost).toBeCloseTo(1.12);
        expect(stats.perRound.play).toBeCloseTo(5.6);
        expect(stats.perRound.use).toBe(4);
        expect(stats.perRound.total).toBeCloseTo(9.6);
    });

    it('gives the open dice of a later round and the cards they pay for', function () {
        const deck = exampleDeck();
        // 6 open dice at 1.12 a card would pay for more than the five drawn
        expect(deckStats(deck).open).toEqual({ dice: 6, cards: 5 });

        // 20 more dice over the 25 cards: 1.92 a card
        deck.cards[6].card.magicCost = { 'charm:class': 3 };
        expect(deckStats(deck).open.dice).toBe(6);
        expect(deckStats(deck).open.cards).toBeCloseTo(6 / 1.92);

        // the Phoenixborn's ability is a repeating cost too
        const card = { name: 'Aradel Summergaard', effectMagicCost: { 'natural:class': 2 } };
        deck.phoenixborn = [{ count: 1, card }];
        expect(deckStats(deck).open.dice).toBe(4);

        // repeating costs of more than ten dice leave none
        card.effectMagicCost = { basic: 8 };
        expect(deckStats(deck).open).toEqual({ dice: 0, cards: 0 });

        deck.cards[0].ff = false;
        expect(deckStats(deck).open).toBeNull();
    });

    it('can play all five cards when the others are free', function () {
        const deck = exampleDeck();
        deck.cards = [...deck.cards.slice(0, 4), entry('Free', 26, undefined, {}, true)];

        expect(deckStats(deck).open).toEqual({ dice: 6, cards: 5 });
    });

    it('splits a later round by magic, beside the dice in the deck', function () {
        const { magics, basic, flexible } = deckStats(exampleDeck()).spread;
        const row = (magic) => magics.find((r) => r.magic === magic);

        expect(row('charm').need).toBeCloseTo(3);
        expect(row('charm').dice).toBe(4);
        expect(row('natural').need).toBeCloseTo(3);
        expect(row('sympathy').need).toBeCloseTo(1.6);
        expect(row('sympathy').dice).toBe(0);
        // dice nothing needs are still shown, and magics with neither aren't
        expect(row('divine')).toEqual({ magic: 'divine', need: 0, dice: 2 });
        expect(row('time')).toBeUndefined();
        expect(basic).toBeCloseTo(1.6);
        expect(flexible).toBeCloseTo(0.4);
    });

    it('counts the other cards by cost', function () {
        const { curve } = deckStats(exampleDeck());

        expect(curve.map((c) => [c.label, c.count])).toEqual([
            ['0', 7],
            ['1', 14],
            ['2', 0],
            ['3+', 4]
        ]);
        expect(curve[3].cards).toEqual([
            { name: 'Druid', count: 2 },
            { name: 'Dear', count: 2 }
        ]);
    });

    it('counts the die sides in the costs of the whole deck', function () {
        const deck = exampleDeck();
        const card = {
            name: 'Aradel Summergaard',
            type: 'Phoenixborn',
            effectMagicCost: { 'natural:class': 1 }
        };
        deck.phoenixborn = [{ count: 1, card }];
        const { levels, power, cardCount } = deckStats(deck).sides;

        expect(levels).toEqual([
            { level: 'power', play: 0, use: 1 },
            { level: 'class', play: 23, use: 4 },
            { level: 'basic', play: 9, use: 0 }
        ]);
        expect(cardCount).toBe(30);
        expect(power.cards).toEqual([{ name: 'Monk', count: 1 }]);
        expect(power.percent).toBeCloseTo(100 / 30);
    });

    it('labels how hungry a deck is for power sides', function () {
        expect(deckStats(exampleDeck()).sides.power.hunger).toBe('low');
        expect([0, 5, 6, 9, 10, 30].map((cards) => powerHunger((cards / 30) * 100))).toEqual([
            'low',
            'low',
            'average',
            'average',
            'high',
            'high'
        ]);
    });

    it('counts each copy of a card that needs a power side once', function () {
        const both = { type: 'Ready Spell', effectMagicCost: { 'charm:power': 1 } };
        const { levels, power } = deckStats({
            cards: [
                entry('Both', 2, { 'charm:power': 1 }, both),
                entry('Parallel', 3, { 'illusion:power / time:power': 1, basic: 1 }),
                // a unit's effect cost isn't counted
                entry('Unit', 5, { 'charm:class': 1 }, { effectMagicCost: { 'charm:power': 1 } })
            ]
        }).sides;

        expect(levels[0]).toEqual({ level: 'power', play: 5, use: 2 });
        expect(power.count).toBe(5);
        expect(power.percent).toBe(50);
    });

    it('is for the whole deck until all of the first five are set', function () {
        const deck = exampleDeck();
        deck.cards[0].ff = false;
        const stats = deckStats(deck);

        expect(stats.firstFiveCount).toBe(4);
        expect(stats.roundOne).toBeNull();
        expect(stats.drawnCount).toBe(30);
        expect(stats.perRound.use).toBe(0);
        expect(stats.averageCost).toBeCloseTo(32 / 30);
    });

    it('uses only the first five cards marked', function () {
        const deck = exampleDeck();
        deck.cards[8].ff = true;

        expect(deckStats(deck).roundOne.total).toBe(8);
        expect(deckStats(deck).drawnCount).toBe(25);
    });

    it("adds the Phoenixborn's ability to every round", function () {
        const deck = exampleDeck();
        const card = {
            name: 'Aradel Summergaard',
            type: 'Phoenixborn',
            effectMagicCost: { 'natural:class': 1 }
        };
        deck.phoenixborn = [{ count: 1, card }];
        const stats = deckStats(deck);

        expect(stats.phoenixborn).toBe('Aradel Summergaard');
        expect(stats.roundOne).toEqual({ play: 4, use: 4, phoenixborn: 1, total: 9 });
        expect(stats.perRound.phoenixborn).toBe(1);
        expect(stats.perRound.total).toBeCloseTo(10.6);
        expect(stats.spread.magics.find((r) => r.magic === 'natural').need).toBeCloseTo(4);
        expect(stats.repeats).toEqual([]);

        // also while the first five isn't set
        deck.cards[0].ff = false;
        expect(deckStats(deck).perRound.phoenixborn).toBe(1);
    });

    it('names the abilities that can be used again in a round', function () {
        const deck = exampleDeck();
        const card = {
            name: 'Jessa Na Ni',
            type: 'Phoenixborn',
            effectMagicCost: { basic: 1 },
            effectRepeats: true
        };
        deck.phoenixborn = [{ count: 1, card }];
        deck.cards[1].card.effectRepeats = true;
        deck.cards[4].card.effectRepeats = true;
        const stats = deckStats(deck);

        expect(stats.roundOne.phoenixborn).toBe(1);
        expect(stats.spread.basic).toBeCloseTo(2.6);
        expect(stats.repeats).toEqual(['Jessa Na Ni', 'Cobra']);
    });

    it("leaves out effect costs of cards that aren't ready spells", function () {
        const deck = exampleDeck();
        deck.cards[4].card.effectMagicCost = { basic: 1 };

        expect(deckStats(deck).roundOne.use).toBe(4);
    });

    it('puts X costs in their own column', function () {
        const deck = exampleDeck();
        deck.cards.push(entry('Farewell', 1, undefined, { xCost: true }));
        const stats = deckStats(deck);

        expect(stats.curve[4]).toEqual({
            label: 'X',
            count: 1,
            cards: [{ name: 'Farewell', count: 1 }]
        });
        expect(stats.hasXCost).toBe(true);
        expect(deckStats(exampleDeck()).hasXCost).toBe(false);
    });

    it('has none for a chimera deck or a deck with no cards', function () {
        expect(deckStats({ mode: 'chimera', cards: [entry('Aspect', 1)] })).toBeNull();
        expect(deckStats({ cards: [] })).toBeNull();
    });
});
