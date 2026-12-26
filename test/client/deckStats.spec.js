describe('deckStats', function () {
    let deckStats;

    beforeAll(async function () {
        ({ deckStats } = await import('../../client/Components/Decks/deckStats.mjs'));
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
        expect(deckStats(exampleDeck()).roundOne).toEqual({ play: 4, use: 4, total: 8 });
    });

    it('costs a later round from the other cards and the first five ready spells', function () {
        const stats = deckStats(exampleDeck());

        expect(stats.drawnCount).toBe(25);
        expect(stats.averageCost).toBeCloseTo(1.12);
        expect(stats.perRound.play).toBeCloseTo(5.6);
        expect(stats.perRound.use).toBe(4);
        expect(stats.perRound.total).toBeCloseTo(9.6);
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
