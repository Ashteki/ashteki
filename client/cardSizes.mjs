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
 * Smallest first. cardWidth is $keyteki-card-*-width.
 *
 * minBoardWidth is the width of the widest home row in each layout (plus 1px for fractional
 * widths), measured with a full hand (5 cards) and empty spellboards. An empty spellboard shrinks
 * to nothing when the board is short of room (PlayerRow.scss), and the hand squeezes its cards
 * together (SquishableCardPanel): the widths allow the hand one card's width less than it asks for.
 *
 * pbRowWidth is the width of a Phoenixborn row with an empty spellboard: the opponent's in compact
 * layout (with their dice in it at large sizes), the player's in compact layout, and either in the
 * full layout (with the draw pile). Spells add to it (spellboardWidth).
 *
 * A player with the full layout setting in a Chimera or Dragonborn game, which is always compact,
 * has their own piles on the board (layout.ownPilesOnBoard): their rows take the full widths.
 */
export const CARD_SIZES = [
    {
        name: 'small',
        height: 54.6,
        cardWidth: 39,
        upgradeOffset: 15,
        minBoardWidth: { compact: 349, full: 382 },
        pbRowWidth: { compactTop: 116, compactBottom: 116, full: 165 }
    },
    {
        name: 'normal',
        height: 91,
        cardWidth: 65,
        upgradeOffset: 15,
        minBoardWidth: { compact: 497, full: 572 },
        pbRowWidth: { compactTop: 168, compactBottom: 168, full: 243 }
    },
    {
        name: 'large',
        height: 127.4,
        cardWidth: 91,
        upgradeOffset: 21,
        minBoardWidth: { compact: 661, full: 762 },
        pbRowWidth: { compactTop: 468, compactBottom: 220, full: 321 }
    },
    {
        name: 'x-large',
        height: 182,
        cardWidth: 130,
        upgradeOffset: 30,
        minBoardWidth: { compact: 889, full: 1029 },
        pbRowWidth: { compactTop: 618, compactBottom: 298, full: 438 }
    }
];

// Cards in a panel have a 5px margin to their right. On the spellboard, more copies in the same
// slot overlap the copy before by this much of a normal size card (SquishableCardPanel).
const CARD_MARGIN = 5;
const DUPE_OVERLAP = 47 / 65;

// A home row (dice, piles, Phoenixborn, spellboard, hand) is as tall as its cards plus its
// padding. On small screens the opponent's dice can have a row of their own, one die tall.
const ROW_PADDING = 8;
const CHIMERA_ROW_PADDING = 4;
const DICE_ROW_HEIGHT = 36;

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
 * @param {{ chimera?: boolean, compact?: boolean, spectating?: boolean,
 *     ownPilesOnBoard?: boolean }} layout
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
 * How a spellboard lays out its spells: a slot for each different card, and more copies of a card
 * overlapping the first. Matches SquishableCardPanel, which sorts by slot.
 * @param {{ cardSlot?: string }[]} spells
 * @returns {{ slots: number, copies: number }}
 */
export function spellboardSlots(spells) {
    const sorted = [...(spells || [])].sort((a, b) => (a.cardSlot < b.cardSlot ? -1 : 1));
    let lastSlot = '';
    let copies = 0;
    for (const spell of sorted) {
        if (spell.cardSlot === lastSlot) {
            copies++;
        }
        lastSlot = spell.cardSlot;
    }

    return { slots: sorted.length - copies, copies };
}

/**
 * How much wider than empty a spellboard is with these spells.
 * @param {typeof CARD_SIZES[number]} size
 * @param {{ slots: number, copies: number }} [spellboard] see spellboardSlots
 */
export function spellboardWidth(size, spellboard) {
    const slot = size.cardWidth + CARD_MARGIN;
    const copy = slot - size.cardWidth * DUPE_OVERLAP;
    return spellboard ? spellboard.slots * slot + spellboard.copies * copy : 0;
}

/**
 * The width the board needs at a card size: its widest row with a full hand, or a Phoenixborn
 * row if spells make that wider.
 * @param {typeof CARD_SIZES[number]} size
 * @param {object} layout see homeRows
 * @param {{ top?: object, bottom?: object }} [spellboards] see spellboardSlots, for the opponent
 *     (top) and the player (bottom)
 */
export function boardWidthNeeded(
    size,
    { chimera, compact, spectating, ownPilesOnBoard },
    spellboards = {}
) {
    const ownFull = !compact || (ownPilesOnBoard && !spectating);
    const rowWidth = (side) => {
        const key =
            !compact || (side === 'bottom' && ownFull)
                ? 'full'
                : side === 'top' || spectating
                  ? 'compactTop'
                  : 'compactBottom';
        return size.pbRowWidth[key] + spellboardWidth(size, spellboards[side]) + 1;
    };

    return Math.max(
        size.minBoardWidth[ownFull ? 'full' : 'compact'],
        // A Chimera has its own row, with no spellboard.
        chimera ? 0 : rowWidth('top'),
        rowWidth('bottom')
    );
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
 * @param {object} [options.spellboards] see boardWidthNeeded
 * @param {string} [options.current] the size chosen last time
 * @returns {string} a size name
 */
export function chooseCardSize({ width, height, layout, upgradeStacks, spellboards, current }) {
    const currentIndex = CARD_SIZES.findIndex((size) => size.name === current);

    for (let i = CARD_SIZES.length - 1; i > 0; i--) {
        const size = CARD_SIZES[i];
        const margin = i > currentIndex ? GROW_MARGIN : 0;
        if (
            boardHeightNeeded(size, layout, upgradeStacks) + margin <= height &&
            boardWidthNeeded(size, layout, spellboards) <= width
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
