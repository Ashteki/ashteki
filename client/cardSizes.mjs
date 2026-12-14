/**
 * Card sizes on the game board, and the 'auto' size that picks the largest one that fits.
 *
 * The numbers match the styles: card heights are $keyteki-card-*-height in styles/_variables.scss,
 * and upgradeOffset is how much of each alteration shows above its unit (.upgrade in
 * Components/GameBoard/Card.scss; small uses the full 15px, like normal). The rest were measured
 * on a real board in each layout.
 */

export const AUTO_CARD_SIZE = 'auto';

/**
 * Smallest first. minBoardWidth is the width of the widest home row in each layout, measured with
 * a full hand (5 cards) and an empty spellboard, so a board narrower than that cuts cards off at
 * the right. The hand can squeeze its cards together (SquishableCardPanel): normal in compact
 * layout allows the hand one card's width (70px) less than it asks for.
 */
export const CARD_SIZES = [
    { name: 'small', height: 54.6, upgradeOffset: 15, minBoardWidth: { compact: 376, full: 376 } },
    { name: 'normal', height: 91, upgradeOffset: 15, minBoardWidth: { compact: 497, full: 645 } },
    {
        name: 'large',
        height: 127.4,
        upgradeOffset: 21,
        minBoardWidth: { compact: 970, full: 860 }
    },
    {
        name: 'x-large',
        height: 182,
        upgradeOffset: 30,
        minBoardWidth: { compact: 1345, full: 1165 }
    }
];

// A home row (dice, piles, Phoenixborn, spellboard, hand) is as tall as its cards plus its
// padding. On small screens the opponent's dice can have a row of their own, one die tall.
const ROW_PADDING = 8;
const CHIMERA_ROW_PADDING = 4;
const DICE_ROW_HEIGHT = 40;

// Each battlefield has 10px padding above and below its cards and a 5px margin under them; the
// opponent's has a 2px dashed line under it.
const BATTLEFIELD_EXTRA = 25;
const BATTLEFIELD_LINE = 2;

// Room for alterations is kept for at least this many on each battlefield, so playing the first
// one doesn't change the card size.
const RESERVED_UPGRADES = 1;

// Going up a size needs this much height to spare, so a board right at the boundary doesn't
// switch back and forth. Width needs none: the board's width doesn't depend on the card size, and
// a margin would keep a board that is only just wide enough at the smaller size.
const GROW_MARGIN = 24;

/**
 * The home rows the board shows at a card size, top to bottom, apart from the battlefields. A row
 * of cards is as tall as the cards plus its padding; a row of dice is a fixed height.
 * @param {{ chimera?: boolean, compact?: boolean, spectating?: boolean }} layout
 * @param {string} sizeName
 * @returns {({ padding: number } | { height: number })[]}
 */
export function homeRows({ chimera, compact, spectating }, sizeName) {
    const row = { padding: ROW_PADDING };
    const diceRow = { height: DICE_ROW_HEIGHT };

    // Matches GameBoard.jsx: the opponent's dice have their own row at small size, and at normal
    // size in compact layout; a player's own dice stay in their hand row.
    const opponentDice =
        sizeName === 'small' || (sizeName === 'normal' && compact) ? [diceRow] : [];

    let opponent;
    if (chimera) {
        // The Chimera's dice stay in its row.
        opponent = [{ padding: CHIMERA_ROW_PADDING }];
    } else if (compact) {
        // The Phoenixborn row only: hand and conjurations are in the stats bar.
        opponent = [row, ...opponentDice];
    } else {
        opponent = [row, row, ...opponentDice];
    }

    // A spectator in compact layout sees the player like an opponent, with no hand row.
    const mine = spectating && compact ? [row, ...opponentDice] : [row, row];

    return [...opponent, ...mine];
}

/**
 * The height the board needs at a card size.
 * @param {typeof CARD_SIZES[number]} size
 * @param {object} layout see homeRows
 * @param {number[]} upgradeStacks the most alterations on one unit, for each battlefield
 */
export function boardHeightNeeded(size, layout, upgradeStacks) {
    const rowsHeight = homeRows(layout, size.name).reduce(
        (total, row) => total + (row.height ?? size.height + row.padding),
        0
    );
    const upgrades = upgradeStacks.reduce(
        (total, stack) => total + Math.max(RESERVED_UPGRADES, stack || 0),
        0
    );
    const battlefields =
        upgradeStacks.length * (size.height + BATTLEFIELD_EXTRA) +
        BATTLEFIELD_LINE +
        upgrades * size.upgradeOffset;

    return rowsHeight + battlefields;
}

/**
 * The largest card size that fits the board's space. Shrinking happens as soon as the current
 * size no longer fits; growing only when the larger size fits with GROW_MARGIN of height to
 * spare. If no size fits, it's small.
 * @param {object} options
 * @param {number} options.width the board's width in pixels
 * @param {number} options.height the board's height in pixels
 * @param {object} options.layout see homeRows
 * @param {number[]} options.upgradeStacks see boardHeightNeeded
 * @param {string} [options.current] the size chosen last time
 * @returns {string} a size name
 */
export function chooseCardSize({ width, height, layout, upgradeStacks, current }) {
    const currentIndex = CARD_SIZES.findIndex((size) => size.name === current);

    for (let i = CARD_SIZES.length - 1; i > 0; i--) {
        const size = CARD_SIZES[i];
        const margin = i > currentIndex ? GROW_MARGIN : 0;
        const minWidth = size.minBoardWidth[layout.compact ? 'compact' : 'full'];
        if (
            boardHeightNeeded(size, layout, upgradeStacks) + margin <= height &&
            minWidth <= width
        ) {
            return size.name;
        }
    }

    return CARD_SIZES[0].name;
}

/**
 * The most alterations on any one unit.
 * @param {{ upgrades?: object[] }[]} cardsInPlay
 */
export function upgradeStack(cardsInPlay) {
    return (cardsInPlay || []).reduce(
        (most, card) => Math.max(most, card.upgrades ? card.upgrades.length : 0),
        0
    );
}

/**
 * How much of each alteration shows above its unit, at a size name.
 * @param {string} name
 */
export function upgradeOffset(name) {
    return (CARD_SIZES.find((size) => size.name === name) || CARD_SIZES[1]).upgradeOffset;
}
