// A test draw: the hands a deck might give over a game. No React here, so the client tests can
// load this module directly.
import { firstFiveSize } from './deckBuilder.mjs';
import { costTotal } from './deckStats.mjs';

/** A number that gives one test draw; another gives another. */
export const newDrawSeed = () => Math.floor(Math.random() * 2 ** 32);

/**
 * A copy's place in the shuffle, from the seed and the copy alone (an FNV-1a hash, then
 * MurmurHash3's final mix). So a change to the deck in the editor leaves its other cards in the
 * same order, rather than shuffling them again.
 */
function shuffleRank(seed, key) {
    let hash = 0x811c9dc5 ^ seed;
    for (let i = 0; i < key.length; i++) {
        hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
    }
    hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
    return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * The hands of one test draw of a hydrated deck, or null for a chimera deck or one with no cards.
 * Round one is the first five, any not set being drawn from the shuffled deck (one copy of a card
 * at most). Each later round draws five more, as if every card is played or discarded, until the
 * deck runs out.
 *
 * - firstFiveCount: how many of the first five are set
 * - hands: for each round its cards, as { key, card }, and the dice they take to play (play)
 * - use: the dice to use the first hand's ready spells and the Phoenixborn's ability, each once,
 *   which every round takes
 * - hasXCost: whether a card drawn costs X, which counts as 0
 * @param {object} deck
 * @param {number} seed from newDrawSeed
 */
export function testDraw(deck, seed) {
    if (deck.mode === 'chimera' || !deck.cards?.length) {
        return null;
    }

    // a card marked for the first five is one copy; the game uses the first five marked
    const firstFive = deck.cards.filter((c) => c.ff).slice(0, firstFiveSize);
    const copies = deck.cards.flatMap((entry) =>
        Array.from({ length: entry.count }, (_, i) => ({
            key: `${entry.id}:${i}`,
            card: entry.card,
            chosen: i === 0 && firstFive.includes(entry)
        }))
    );
    const firstHand = copies.filter((copy) => copy.chosen);
    let drawPile = copies
        .filter((copy) => !copy.chosen)
        .map((copy) => ({ ...copy, rank: shuffleRank(seed, copy.key) }))
        .sort((a, b) => a.rank - b.rank);

    for (const copy of drawPile) {
        if (firstHand.length === firstFiveSize) {
            break;
        }
        if (!firstHand.some((c) => c.card.name === copy.card.name)) {
            firstHand.push(copy);
        }
    }
    drawPile = drawPile.filter((copy) => !firstHand.includes(copy));

    const hands = [firstHand];
    for (let i = 0; i < drawPile.length; i += firstFiveSize) {
        hands.push(drawPile.slice(i, i + firstFiveSize));
    }

    // other types' effect costs aren't paid each round, or are the opponent's to pay
    const repeating = firstHand.map((c) => c.card).filter((card) => card.type === 'Ready Spell');
    const phoenixborn = deck.phoenixborn?.[0]?.card;

    return {
        firstFiveCount: firstFive.length,
        hands: hands.map((hand) => ({
            cards: hand.map(({ key, card }) => ({ key, card })),
            play: hand.reduce((sum, { card }) => sum + costTotal(card.magicCost), 0)
        })),
        use: [...repeating, phoenixborn].reduce(
            (sum, card) => sum + costTotal(card?.effectMagicCost),
            0
        ),
        hasXCost: copies.some(({ card }) => card.xCost)
    };
}
