describe('testDraw', function () {
    let testDraw;

    beforeAll(async function () {
        ({ testDraw } = await import('../../client/Components/Decks/deckDraw.mjs'));
    });

    const entry = (name, count, magicCost, extra = {}, ff = undefined) => ({
        id: name,
        count,
        ff,
        card: { name, type: 'Ally', magicCost, ...extra }
    });

    const exampleDeck = () => ({
        phoenixborn: [{ count: 1, card: { name: 'Aradel', effectMagicCost: { basic: 1 } } }],
        cards: [
            entry('Gilder', 1, {}, { type: 'Ready Spell', effectMagicCost: { basic: 1 } }, true),
            entry('Ally1', 3, { 'natural:class': 2 }, { effectMagicCost: { basic: 5 } }, true),
            entry('Ally2', 3, { 'natural:class': 1, basic: 1 }, {}, true),
            entry('Ally3', 3, { 'charm:class / time:class': 1 }, {}, true),
            entry('Ally4', 2, undefined, {}, true),
            entry('Other1', 9, { basic: 1 }),
            entry('Other2', 9, { basic: 1 })
        ]
    });
    const names = (hand) => hand.cards.map((c) => c.card.name);
    const keys = (draw) => draw.hands.flatMap((hand) => hand.cards.map((c) => c.key));

    it('starts with the first five, then draws five a round until the deck runs out', function () {
        const draw = testDraw(exampleDeck(), 1);

        expect(draw.firstFiveCount).toBe(5);
        expect(names(draw.hands[0])).toEqual(['Gilder', 'Ally1', 'Ally2', 'Ally3', 'Ally4']);
        expect(draw.hands.map((h) => h.cards.length)).toEqual([5, 5, 5, 5, 5, 5]);
        // every copy once
        expect(new Set(keys(draw)).size).toBe(30);
    });

    it('gives the same draw for a seed and others for other seeds', function () {
        const deck = exampleDeck();

        expect(testDraw(deck, 7)).toEqual(testDraw(deck, 7));
        const draws = new Set([1, 2, 3, 4, 5].map((seed) => keys(testDraw(deck, seed)).join()));
        expect(draws.size).toBe(5);
    });

    it('draws each card about equally often', function () {
        const deck = exampleDeck();
        const seen = {};
        for (let seed = 0; seed < 5000; seed++) {
            for (const { key } of testDraw(deck, seed).hands[1].cards) {
                seen[key] = (seen[key] || 0) + 1;
            }
        }

        // five of the 25 cards: 1000 times each, with a standard deviation of 28
        expect(Object.keys(seen).length).toBe(25);
        expect(Math.min(...Object.values(seen))).toBeGreaterThan(850);
        expect(Math.max(...Object.values(seen))).toBeLessThan(1150);
    });

    it('keeps the order of the other cards when the deck changes', function () {
        const deck = exampleDeck();
        const before = keys(testDraw(deck, 3)).filter((key) => key !== 'Other2:8');
        deck.cards[6].count = 8;

        expect(keys(testDraw(deck, 3))).toEqual(before);
    });

    it('fills a first five that is not all set with single copies', function () {
        const deck = exampleDeck();
        deck.cards.slice(1).forEach((e) => (e.ff = false));

        for (let seed = 0; seed < 50; seed++) {
            const draw = testDraw(deck, seed);
            expect(draw.firstFiveCount).toBe(1);
            expect(names(draw.hands[0])[0]).toBe('Gilder');
            expect(new Set(names(draw.hands[0])).size).toBe(5);
            expect(new Set(keys(draw)).size).toBe(30);
        }
    });

    it('uses only the first five cards marked', function () {
        const deck = exampleDeck();
        deck.cards[5].ff = true;

        expect(names(testDraw(deck, 1).hands[0])).not.toContain('Other1');
    });

    it('counts the dice to play each hand, and to use the repeating abilities', function () {
        const draw = testDraw(exampleDeck(), 1);

        expect(draw.hands[0].play).toBe(5);
        expect(draw.hands.reduce((sum, h) => sum + h.play, 0)).toBe(33);
        // the ready spell and the Phoenixborn, not the ally
        expect(draw.use).toBe(2);
        expect(draw.hasXCost).toBe(false);
    });

    it('handles a deck of a few cards', function () {
        const draw = testDraw({ cards: [entry('Ally1', 3)] }, 1);

        expect(draw.hands.map((h) => h.cards.length)).toEqual([1, 2]);
    });

    it('has none for a chimera deck or a deck with no cards', function () {
        expect(testDraw({ mode: 'chimera', cards: [entry('Aspect', 1)] }, 1)).toBeNull();
        expect(testDraw({ cards: [] }, 1)).toBeNull();
    });
});
