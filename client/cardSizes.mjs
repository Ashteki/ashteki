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
 * Smallest first. minBoardWidth is the width of the widest home row with a full hand and a full
 * spellboard (5 cards each), so a board narrower than that cuts cards off at the right.
 */
export const CARD_SIZES = [
    { name: 'small', height: 54.6, upgradeOffset: 15, minBoardWidth: 490 },
    { name: 'normal', height: 91, upgradeOffset: 15, minBoardWidth: 670 },
    { name: 'large', height: 127.4, upgradeOffset: 21, minBoardWidth: 915 },
    { name: 'x-large', height: 182, upgradeOffset: 30, minBoardWidth: 1245 }
];

// A home row (dice, piles, Phoenixborn, spellboard, hand) is as tall as its cards plus its
// padding. Rows that show the dice box without a size class are never shorter than that box.
const ROW_PADDING = 8;
const CHIMERA_ROW_PADDING = 4;
const DICE_BOX_HEIGHT = 91;

// Each battlefield has 10px padding above and below its cards and a 5px margin under them; the
// opponent's has a 2px dashed line under it.
const BATTLEFIELD_EXTRA = 25;
const BATTLEFIELD_LINE = 2;

// Room for alterations is kept for at least this many on each battlefield, so playing the first
// one doesn't change the card size.
const RESERVED_UPGRADES = 1;

// Going up a size needs this much room to spare, so a board right at the boundary doesn't
// switch back and forth.
const GROW_MARGIN = 24;

/**
 * The home rows the board shows, top to bottom, apart from the battlefields.
 * @param {{ chimera?: boolean, compact?: boolean, spectating?: boolean }} layout
 * @returns {{ padding: number, minHeight: number }[]}
 */
export function homeRows({ chimera, compact, spectating }) {
    const row = { padding: ROW_PADDING, minHeight: 0 };
    const rowWithDice = { padding: ROW_PADDING, minHeight: DICE_BOX_HEIGHT };

    let opponent;
    if (chimera) {
        opponent = [{ padding: CHIMERA_ROW_PADDING, minHeight: DICE_BOX_HEIGHT }];
    } else if (compact) {
        // Their dice move into the Phoenixborn row; hand and conjurations go to the stats bar.
        opponent = [rowWithDice];
    } else {
        opponent = [row, row];
    }

    // A spectator in compact layout sees the player like an opponent: dice in the Phoenixborn
    // row and no hand row.
    const mine = spectating && compact ? [rowWithDice] : [row, row];

    return [...opponent, ...mine];
}

/**
 * The height the board needs at a card size.
 * @param {typeof CARD_SIZES[number]} size
 * @param {{ padding: number, minHeight: number }[]} rows from homeRows
 * @param {number[]} upgradeStacks the most alterations on one unit, for each battlefield
 */
export function boardHeightNeeded(size, rows, upgradeStacks) {
    const rowsHeight = rows.reduce(
        (total, row) => total + Math.max(size.height, row.minHeight) + row.padding,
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
 * size no longer fits; growing only when the larger size fits with GROW_MARGIN to spare. If no
 * size fits, it's small.
 * @param {object} options
 * @param {number} options.width the board's width in pixels
 * @param {number} options.height the board's height in pixels
 * @param {{ padding: number, minHeight: number }[]} options.rows from homeRows
 * @param {number[]} options.upgradeStacks see boardHeightNeeded
 * @param {string} [options.current] the size chosen last time
 * @returns {string} a size name
 */
export function chooseCardSize({ width, height, rows, upgradeStacks, current }) {
    const currentIndex = CARD_SIZES.findIndex((size) => size.name === current);

    for (let i = CARD_SIZES.length - 1; i > 0; i--) {
        const size = CARD_SIZES[i];
        const margin = i > currentIndex ? GROW_MARGIN : 0;
        if (
            boardHeightNeeded(size, rows, upgradeStacks) + margin <= height &&
            size.minBoardWidth + margin <= width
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
