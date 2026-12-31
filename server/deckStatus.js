/**
 * Adds the card data to each entry of a deck, and says whether it is legal to play and which rules
 * it breaks. The client has its own version of this (validateDeck in deckBuilder.mjs).
 * @param {object} deck - changed
 * @param {object} cards - the card data, by id
 */
function deckStatus(deck, cards) {
    for (const list of ['cards', 'conjurations', 'phoenixborn', 'ultimate', 'behaviour']) {
        for (const entry of deck[list] || []) {
            entry.card = cards[entry.id];
        }
    }

    const sumCounts = (entries) => entries.reduce((sum, entry) => sum + entry.count, 0);
    const isChimera = deck.mode === 'chimera';
    const cardCount = sumCounts(deck.cards);
    const legalCardCount = isChimera ? 18 : 30;
    const hasPhoenixborn = deck.phoenixborn.length > 0;
    const tenDice = sumCounts(deck.dicepool) === (isChimera ? 5 : 10);
    const maxThree = !deck.cards.some((c) => c.count > 3);

    const uniqueCards = deck.cards.filter((c) => c.card.phoenixborn);
    const uniques =
        !hasPhoenixborn ||
        // none for other pbs
        (uniqueCards.every((c) => c.card.phoenixborn === deck.phoenixborn[0].card.name) &&
            // max 3 uniques unless in onecollection format when all are allowed
            (sumCounts(uniqueCards) <= 3 || deck.format === 'onecollection'));

    const hasConjurations = deck.cards
        .concat(deck.phoenixborn)
        .flatMap((c) => c.card.conjurations || [])
        .every(({ stub }) => deck.conjurations.some((c) => c.id === stub));

    const bloodCount = (blood) => sumCounts(deck.cards.filter((c) => c.card.blood === blood));
    const aspectCheck = !isChimera || (bloodCount(1) === 9 && bloodCount(2) === 9);

    // no chimera or Dragonborn cards in a player's deck
    const playerCards =
        ['chimera', 'dragonborn'].includes(deck.mode) ||
        [...deck.cards, ...deck.phoenixborn, ...(deck.conjurations || [])].every(
            (c) => (c.card?.deckType || 'player') === 'player'
        );

    return {
        basicRules: hasPhoenixborn && cardCount === legalCardCount,
        cardCount,
        legalCardCount,
        phoenixbornCount: deck.phoenixborn.length,
        maxThree,
        legalToPlay:
            hasPhoenixborn &&
            maxThree &&
            cardCount === legalCardCount &&
            hasConjurations &&
            tenDice &&
            uniques &&
            aspectCheck &&
            playerCards,
        hasConjurations,
        tenDice,
        uniques,
        aspectCheck,
        playerCards
    };
}

module.exports = deckStatus;
