describe('groupDeckCards', function () {
    let groupDeckCards;

    beforeAll(async function () {
        ({ groupDeckCards } = await import('../../client/Components/Decks/groupDeckCards.mjs'));
    });

    const entry = (id, count, card) => ({ id, count, card });

    it('groups cards by type in the deck list order, sorting each group by id', function () {
        const groups = groupDeckCards([
            entry('juggle', 1, { type: 'Action Spell' }),
            entry('eagle-trainer', 3, { type: 'Ally' }),
            entry('aerial-strike', 3, { type: 'Action Spell' }),
            entry('ethersight', 3, { type: 'Ready Spell' })
        ]);

        expect(groups.map((g) => g.name)).toEqual(['Ready Spell', 'Ally', 'Action Spell']);
        expect(groups[2].cards.map((c) => c.id)).toEqual(['aerial-strike', 'juggle']);
        expect(groups[2].count).toBe(4);
    });

    it('groups aspects by blood', function () {
        const groups = groupDeckCards([entry('a', 3, { type: 'Aspect', blood: 2 })]);

        expect(groups.map((g) => g.name)).toEqual(['2 Blood Aspect']);
    });

    it('keeps cards it has no place for, so every counted card is shown', function () {
        const cards = [
            entry('ethersight', 3, { type: 'Ready Spell' }),
            entry('old-stub', 2, {}), // not in the card data
            entry('some-dragonborn', 1, { type: 'Dragonborn' })
        ];
        const groups = groupDeckCards(cards);

        expect(groups.map((g) => g.name)).toEqual(['Ready Spell', 'Dragonborn', 'Unknown card']);
        expect(groups.reduce((acc, g) => acc + g.count, 0)).toBe(6);
    });
});
