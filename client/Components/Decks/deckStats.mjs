// The dice a deck costs to play, worked out from its card data. No React here, so the client
// tests can load this module directly.
//
// The method is from https://wiki.ashes.live/books/articles/page/ashes-normal-coaching: the
// first five are played in round one and their ready spells are used every round, while the
// other cards are drawn, up to five a round. To that we add the Phoenixborn's ability, used once
// every round. These are estimates: dice gained from effects, and using the ready spells drawn
// later, aren't counted.
//
// The dice left after those repeating costs ("open dice"), and how many cards they pay for, are
// from https://wiki.ashes.live/books/articles/page/exploring-the-resource-curve-in-ashes-reborn
import { firstFiveSize, playerDiceCount, playerMagics } from './deckBuilder.mjs';

const emptyCost = () => ({ total: 0, basic: 0, flexible: 0, magics: {} });

/**
 * Adds a cost from the card data ("natural:class", "basic", or "a / b" for a parallel cost,
 * which is flexible as either magic pays it) to a running total.
 */
function addCost(sum, cost, times = 1) {
    for (const [key, count] of Object.entries(cost || {})) {
        const dice = count * times;
        const magic = key.split(':')[0];
        sum.total += dice;
        if (key.includes('/')) {
            sum.flexible += dice;
        } else if (magic === 'basic') {
            sum.basic += dice;
        } else {
            sum.magics[magic] = (sum.magics[magic] || 0) + dice;
        }
    }
}

/** All the dice of a cost from the card data. */
export const costTotal = (cost) => Object.values(cost || {}).reduce((sum, count) => sum + count, 0);

// How hungry a deck is for power sides, by the percentage of its cards that need one: the first
// row it reaches. About a quarter of the 30-card precons are low and a quarter are high.
export const powerHungerLevels = [
    { label: 'high', from: 33 },
    { label: 'average', from: 20 },
    { label: 'low', from: 0 }
];

/** The label for a percentage of cards needing a power side, rounded as it's shown. */
export const powerHunger = (percent) =>
    powerHungerLevels.find((level) => Math.round(percent) >= level.from).label;

const costLevels = ['power', 'class', 'basic'];

/**
 * The die sides a whole deck's costs ask for, every copy counted.
 * A parallel cost has the same level for both its magics, so it counts once at that level.
 */
function costSides(entries, phoenixborn) {
    const sides = costLevels.map((level) => ({ level, play: 0, use: 0 }));
    const add = (cost, column, times) => {
        for (const [key, count] of Object.entries(cost || {})) {
            const side = sides.find((s) => key.endsWith(s.level));
            side[column] += count * times;
        }
    };
    const needsPower = (cost) => Object.keys(cost || {}).some((key) => key.endsWith('power'));

    const power = { count: 0, cards: [] };
    let cardCount = 0;
    for (const { card, count } of entries) {
        const effectCost = card.type === 'Ready Spell' ? card.effectMagicCost : undefined;
        add(card.magicCost, 'play', count);
        add(effectCost, 'use', count);
        cardCount += count;
        if (needsPower(card.magicCost) || needsPower(effectCost)) {
            power.count += count;
            power.cards.push({ name: card.name, count });
        }
    }
    add(phoenixborn.effectMagicCost, 'use', 1);

    const percent = cardCount ? (power.count / cardCount) * 100 : 0;

    return {
        levels: sides,
        power: { ...power, percent, hunger: powerHunger(percent) },
        cardCount
    };
}

// Cards of this cost or more share the last column of the cost curve
const curveTop = 3;

function costCurve(entries) {
    const columns = [0, 1, 2, 3].map((cost) => ({
        label: cost === curveTop ? `${cost}+` : `${cost}`,
        count: 0,
        cards: []
    }));
    const xColumn = { label: 'X', count: 0, cards: [] };
    for (const { card, count } of entries) {
        const column = card.xCost
            ? xColumn
            : columns[Math.min(costTotal(card.magicCost), curveTop)];
        column.count += count;
        column.cards.push({ name: card.name, count });
    }

    return xColumn.count > 0 ? [...columns, xColumn] : columns;
}

/**
 * The dice costs of a hydrated deck, or null for a chimera deck or one with no cards.
 *
 * - firstFiveCount: how many of the first five are set. Until all are, there's no roundOne,
 *   and the other figures are for the whole deck, without the use of any ready spells.
 * - roundOne: dice to play the first five (play), use its ready spells (use) and use the
 *   Phoenixborn's ability (phoenixborn)
 * - perRound: dice a later round takes: five cards at the average cost (play), and the same
 *   use of the first five's ready spells and the Phoenixborn's ability
 * - open: the dice a later round has left after those uses (dice), and how many cards of average
 *   cost they pay for (cards), up to the five drawn. Null until the first five are set
 * - spread: perRound by magic, with the dice the deck has of each. Basic and flexible costs
 *   are apart, as they need no particular dice
 * - sides: for the whole deck, first five included, the power, class and basic dice in its costs
 *   (levels: play for playing the cards, use for its ready spells and the Phoenixborn's ability),
 *   and the cards that need a power side for either (power: count, percent, cards, and hunger,
 *   its label from powerHungerLevels)
 * - curve: how many of the drawn cards cost 0, 1, 2, 3 or more, and X
 * - phoenixborn: the Phoenixborn's name
 * - repeats: names of those cards whose ability can be paid for again in a round, as it's
 *   counted once
 * - hasXCost: whether a card costs X, which counts as 0
 * @param {object} deck
 */
export function deckStats(deck) {
    if (deck.mode === 'chimera' || !deck.cards?.length) {
        return null;
    }

    // a card marked for the first five is one copy; the game uses the first five marked
    const firstFive = deck.cards.filter((c) => c.ff).slice(0, firstFiveSize);
    const complete = firstFive.length === firstFiveSize;
    const drawn = complete
        ? deck.cards
              .map((e) => ({ card: e.card, count: e.count - (firstFive.includes(e) ? 1 : 0) }))
              .filter((e) => e.count > 0)
        : deck.cards;
    const drawnCount = drawn.reduce((sum, e) => sum + e.count, 0);

    const firstFivePlay = emptyCost();
    const use = emptyCost();
    if (complete) {
        for (const { card } of firstFive) {
            addCost(firstFivePlay, card.magicCost);
            // other types' effect costs aren't paid each round, or are the opponent's to pay
            if (card.type === 'Ready Spell') {
                addCost(use, card.effectMagicCost);
            }
        }
    }

    const phoenixborn = deck.phoenixborn?.[0]?.card || {};
    const ability = emptyCost();
    addCost(ability, phoenixborn.effectMagicCost);
    const everyRound = use.total + ability.total;

    const drawnPlay = emptyCost();
    for (const { card, count } of drawn) {
        addCost(drawnPlay, card.magicCost, count);
    }

    const perRound = (dice) => (drawnCount ? (dice / drawnCount) * firstFiveSize : 0);
    const averageCost = drawnCount ? drawnPlay.total / drawnCount : 0;
    const openDice = Math.max(playerDiceCount - everyRound, 0);
    const mostCards = Math.min(firstFiveSize, drawnCount);
    const dice = (magic) => deck.dicepool?.find((d) => d.magic === magic)?.count || 0;

    return {
        firstFiveCount: firstFive.length,
        roundOne: complete
            ? {
                  play: firstFivePlay.total,
                  use: use.total,
                  phoenixborn: ability.total,
                  total: firstFivePlay.total + everyRound
              }
            : null,
        perRound: {
            play: perRound(drawnPlay.total),
            use: use.total,
            phoenixborn: ability.total,
            total: perRound(drawnPlay.total) + everyRound
        },
        open: complete
            ? {
                  dice: openDice,
                  cards: averageCost > 0 ? Math.min(openDice / averageCost, mostCards) : mostCards
              }
            : null,
        drawnCount,
        averageCost,
        spread: {
            magics: playerMagics
                .map((magic) => ({
                    magic,
                    need:
                        perRound(drawnPlay.magics[magic] || 0) +
                        (use.magics[magic] || 0) +
                        (ability.magics[magic] || 0),
                    dice: dice(magic)
                }))
                .filter((row) => row.need > 0 || row.dice > 0),
            basic: perRound(drawnPlay.basic) + use.basic + ability.basic,
            flexible: perRound(drawnPlay.flexible) + use.flexible + ability.flexible
        },
        sides: costSides(deck.cards, phoenixborn),
        curve: costCurve(drawn),
        phoenixborn: phoenixborn.name,
        repeats: [phoenixborn, ...(complete ? firstFive.map((e) => e.card) : [])]
            .filter(
                (card) => card.effectRepeats && ['Phoenixborn', 'Ready Spell'].includes(card.type)
            )
            .map((card) => card.name),
        hasXCost: deck.cards.some((e) => e.card.xCost)
    };
}
