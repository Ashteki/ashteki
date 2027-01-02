// Pure functions for building and checking decks. No React or Redux here, so the client
// tests can load this module directly.
//
// A deck comes in two shapes:
// - stored: what the server sends and saves. Each card list holds { id, count, ff }.
// - hydrated: each entry also has `card`, the card data for that id, and the deck has a
//   `status` saying whether it is legal. The deck lists and the deck summary show this shape.

export const conjurationTypes = [
    'Conjuration',
    'Conjured Alteration Spell',
    'Conjured Aspect',
    'Conjured Reaction Spell'
];
export const leaderTypes = ['Phoenixborn', 'Chimera'];

// The most copies of one card a deck can have
export const maxCopies = 3;

// The cards in a starting hand. A deck can name them, marked " ff" in its card list; the game
// fills the rest of the hand at random, and uses only the first five marked if there are more.
export const firstFiveSize = 5;

const magicAliases = {
    art: 'artifice',
    artifice: 'artifice',
    ast: 'astral',
    astral: 'astral',
    cer: 'ceremonial',
    ceremonial: 'ceremonial',
    cha: 'charm',
    charm: 'charm',
    div: 'divine',
    divine: 'divine',
    ill: 'illusion',
    illusion: 'illusion',
    nat: 'natural',
    nature: 'natural',
    natural: 'natural',
    sym: 'sympathy',
    sympathy: 'sympathy',
    tim: 'time',
    time: 'time',
    rage: 'rage'
};

/**
 * A new, empty deck in the stored shape.
 * @param {boolean} isChimera
 */
export function newDeck(isChimera) {
    if (isChimera) {
        return {
            name: 'New Deck',
            phoenixborn: [{ id: 'corpse-of-viros', count: 1 }],
            cards: [],
            conjurations: [],
            dicepool: [{ magic: 'rage', count: 5 }],
            notes: '',
            mode: 'chimera'
        };
    }

    return {
        name: 'New Deck',
        phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
        cards: [],
        conjurations: [],
        dicepool: [],
        notes: ''
    };
}

/**
 * Whether a card is of the kind a deck uses: chimera cards for a chimera deck, and for a player's
 * deck neither chimera nor Dragonborn cards. Player cards have no deckType.
 */
export function isForDeckKind(card, isChimera) {
    return (card.deckType || 'player') === (isChimera ? 'chimera' : 'player');
}

/** Whether a card goes in the main card list (not a Phoenixborn, conjuration and so on). */
export function isDeckCard(card) {
    return (
        !conjurationTypes.includes(card.type) &&
        !leaderTypes.includes(card.type) &&
        card.type !== 'Behaviour' &&
        !card.stub.endsWith('-ultimate')
    );
}

/**
 * Splits text into lines that start with a count, such as "3 Charm" or "2x Molten Gold".
 * Lines that don't start with a number are ignored.
 */
function parseCountedLines(text) {
    const lines = [];
    for (const rawLine of (text || '').split('\n')) {
        const match = /^(\d+)x?\s*(.*)$/.exec(rawLine.trim());
        if (match) {
            lines.push({ count: parseInt(match[1]), rest: match[2].trim() });
        }
    }

    return lines;
}

/**
 * Finds a card by stub or exact name, ignoring case, or else by part of its name if only one
 * card matches.
 * @param {string} searchText
 * @param {object[]} cardPool the cards to search
 */
export function findCard(searchText, cardPool) {
    const search = searchText.toLowerCase();
    const exactMatch = cardPool.find(
        (card) => card.stub === searchText || card.name.toLowerCase() === search
    );
    if (exactMatch) {
        return exactMatch;
    }

    const matches = cardPool.filter((card) => card.name.toLowerCase().includes(search));

    return matches.length === 1 ? matches[0] : null;
}

/**
 * Reads one line of a card list, such as "3 Molten Gold" or "1 Hammer Knight ff". Returns null
 * for a line without a count, or whose name isn't a card that goes in the main list.
 * @param {string} rawLine
 * @param {object[]} cardPool the cards a name can match
 * @returns {{ count: number, rest: string, card: object, ff: boolean } | null}
 */
function parseCardLine(rawLine, cardPool) {
    const match = /^(\d+)x?\s*(.*)$/.exec(rawLine.trim());
    if (!match) {
        return null;
    }

    const rest = match[2].trim();
    let name = rest;
    let ff = false;
    if (name.toLowerCase().endsWith(' ff')) {
        ff = true;
        name = name.slice(0, -3).trim();
    }

    const card = name && findCard(name, cardPool);
    if (!card || !isDeckCard(card)) {
        return null;
    }

    return { count: parseInt(match[1]), rest, card, ff };
}

/**
 * Reads a card list such as "3 Molten Gold\n1 Hammer Knight ff" into stored card entries.
 * A name followed by " ff" (in any case) is in the first five. Unknown names, and cards that
 * don't go in the main list, are left out: this runs on every keystroke, so a part-typed name
 * can match the wrong card for a moment.
 * @param {string} text
 * @param {object[]} cardPool the cards a name can match
 * @returns {{ id: string, count: number, ff: boolean }[]}
 */
export function parseCardList(text, cardPool) {
    const entries = [];

    for (const rawLine of (text || '').split('\n')) {
        const line = parseCardLine(rawLine, cardPool);
        if (!line) {
            continue;
        }

        const existing = entries.find((e) => e.id === line.card.stub);
        if (existing) {
            existing.count += line.count;
            existing.ff = existing.ff || line.ff;
        } else {
            entries.push({ id: line.card.stub, count: line.count, ff: line.ff });
        }
    }

    return entries;
}

/**
 * Changes how many copies of a card a card list has, keeping the rest of the text as it is.
 * Adding raises the count on the card's first line, or appends a line if it has none.
 * Removing lowers the counts from its last line up, and drops lines that reach 0.
 * @param {string} text
 * @param {object} card the card to add or remove
 * @param {number} change how many copies to add, or (negative) to remove
 * @param {object[]} cardPool the cards a name can match
 */
export function changeCardCount(text, card, change, cardPool) {
    const lines = (text || '').split('\n');
    const cardLines = [];
    lines.forEach((rawLine, index) => {
        const line = parseCardLine(rawLine, cardPool);
        if (line?.card.stub === card.stub) {
            cardLines.push({ index, ...line });
        }
    });

    if (change > 0) {
        if (cardLines.length === 0) {
            return appendLine(text, cardListLine(change, card));
        }

        const first = cardLines[0];
        lines[first.index] = `${first.count + change} ${first.rest}`;
        return lines.join('\n');
    }

    let toRemove = -change;
    const dropped = new Set();
    for (const line of cardLines.reverse()) {
        if (toRemove <= 0) {
            break;
        }

        const removed = Math.min(toRemove, line.count);
        toRemove -= removed;
        if (removed === line.count) {
            dropped.add(line.index);
        } else {
            lines[line.index] = `${line.count - removed} ${line.rest}`;
        }
    }

    return lines.filter((_, index) => !dropped.has(index)).join('\n');
}

/**
 * Puts a card in the first five, or takes it out, keeping the rest of the text as it is.
 * Putting it in marks the card's first line with " ff", unless a line of it has one already.
 * Taking it out removes the mark from all its lines. A card the list doesn't have is left out.
 * @param {string} text
 * @param {object} card
 * @param {boolean} inFirstFive
 * @param {object[]} cardPool the cards a name can match
 */
export function setFirstFive(text, card, inFirstFive, cardPool) {
    const lines = (text || '').split('\n');
    const cardLines = [];
    lines.forEach((rawLine, index) => {
        const line = parseCardLine(rawLine, cardPool);
        if (line?.card.stub === card.stub) {
            cardLines.push({ index, ...line });
        }
    });

    if (inFirstFive) {
        if (cardLines.length === 0 || cardLines.some((line) => line.ff)) {
            return text;
        }

        const first = cardLines[0];
        lines[first.index] = `${first.count} ${first.rest} ff`;
        return lines.join('\n');
    }

    for (const line of cardLines.filter((line) => line.ff)) {
        lines[line.index] = `${line.count} ${line.rest.slice(0, -3).trim()}`;
    }

    return lines.join('\n');
}

/**
 * The text for a card list, one "count name" line per entry.
 * @param {{ id: string, count: number, ff?: boolean }[]} entries
 * @param {Object<string, object>} cardsById
 */
export function formatCardList(entries, cardsById) {
    return (entries || [])
        .map((e) => `${e.count} ${cardsById[e.id]?.name ?? e.id}${e.ff ? ' ff' : ''}\n`)
        .join('');
}

/**
 * The text line that adds a card, for the card lookup box.
 */
export function cardListLine(count, card) {
    return `${count} ${card.name}\n`;
}

/**
 * Appends a line to a list, starting a new line first if the text doesn't end with one.
 */
export function appendLine(text, line) {
    if (!text || text.endsWith('\n')) {
        return (text || '') + line;
    }

    return text + '\n' + line;
}

/**
 * Reads a dice list such as "5 charm\n5 nat" into a dice pool. Counts for the same magic are
 * added together, and unknown magic is left out.
 * @param {string} text
 * @param {boolean} allowRage rage dice are only for chimera decks
 */
export function parseDiceList(text, allowRage = false) {
    const dicepool = [];

    for (const { count, rest } of parseCountedLines(text)) {
        const magic = magicAliases[rest.toLowerCase()];
        if (!magic || (magic === 'rage' && !allowRage)) {
            continue;
        }

        const existing = dicepool.find((d) => d.magic === magic);
        if (existing) {
            existing.count += count;
        } else {
            dicepool.push({ magic, count });
        }
    }

    return dicepool;
}

export function formatDiceList(dicepool) {
    return (dicepool || []).map((d) => `${d.count} ${d.magic}\n`).join('');
}

// The magics a player deck's dice can have, and how many dice it has
export const playerMagics = [
    'ceremonial',
    'charm',
    'divine',
    'illusion',
    'natural',
    'sympathy',
    'time',
    'artifice',
    'astral'
];
export const playerDiceCount = 10;

/**
 * The dice of each magic a card needs: for its cost and for its effect cost (such as a ready
 * spell's), whichever needs more. Basic magic and parallel costs ("charm or time") need no
 * particular dice, so they're left out.
 * @param {object} card card data
 * @returns {Object<string, number>} dice needed by magic
 */
export function cardDiceNeeds(card) {
    const needs = {};
    for (const cost of [card.magicCost, card.effectMagicCost]) {
        const costNeeds = {};
        for (const [key, count] of Object.entries(cost || {})) {
            // a key is "natural:class", "natural:power", "basic", or "a / b" for a parallel cost
            const magic = key.split(':')[0];
            if (key.includes('/') || !playerMagics.includes(magic)) {
                continue;
            }

            costNeeds[magic] = (costNeeds[magic] || 0) + count;
        }

        for (const [magic, count] of Object.entries(costNeeds)) {
            needs[magic] = Math.max(needs[magic] || 0, count);
        }
    }

    return needs;
}

/**
 * Changes the number of dice of a magic in a dice pool, keeping it between 0 and the dice a
 * deck has room for.
 * @param {{ magic: string, count: number }[]} dicepool
 * @param {string} magic
 * @param {number} change dice to add, or (negative) to take away
 * @returns {{ magic: string, count: number }[]} a new dice pool, or the same one if unchanged
 */
export function changeDiceCount(dicepool, magic, change) {
    const current = dicepool.find((d) => d.magic === magic)?.count || 0;
    const room = playerDiceCount - sumCounts(dicepool);
    const count = Math.max(0, Math.min(current + change, current + room));
    if (count === current) {
        return dicepool;
    }

    if (current === 0) {
        return [...dicepool, { magic, count }];
    }

    return dicepool
        .map((d) => (d.magic === magic ? { magic, count } : d))
        .filter((d) => d.count > 0);
}

/**
 * Adds the dice a card needs that a dice pool doesn't have, as far as there is room.
 * @param {{ magic: string, count: number }[]} dicepool
 * @param {object} card card data
 */
export function addCardDice(dicepool, card) {
    let pool = dicepool;
    for (const [magic, need] of Object.entries(cardDiceNeeds(card))) {
        const have = pool.find((d) => d.magic === magic)?.count || 0;
        if (need > have) {
            pool = changeDiceCount(pool, magic, need - have);
        }
    }

    return pool;
}

/**
 * The conjurations a deck needs: those of its Phoenixborn and cards, and of those conjurations
 * in turn, each with the number of copies the card data gives.
 * @param {string[]} ids the Phoenixborn and card ids
 * @param {Object<string, object>} cardsById
 */
export function deriveConjurations(ids, cardsById) {
    const conjurations = [];
    const visit = (id) => {
        for (const conj of cardsById[id]?.conjurations || []) {
            const conjCard = cardsById[conj.stub];
            if (!conjCard || conjurations.some((c) => c.id === conj.stub)) {
                continue;
            }

            conjurations.push({ id: conj.stub, count: conjCard.copies || 1 });
            visit(conj.stub);
        }
    };
    ids.forEach(visit);

    return conjurations;
}

/**
 * Builds a deck in the stored shape from what the deck editor holds. Conjurations, and a
 * chimera's behaviour and ultimate cards, follow from the Phoenixborn and cards.
 * @param {object} base the deck being edited: fields the editor doesn't change are kept
 * @param {{ name: string, phoenixborn: string, cards: object[], dicepool: object[], notes: string }} draft
 * @param {Object<string, object>} cardsById
 */
export function buildDeck(base, draft, cardsById) {
    const leader = cardsById[draft.phoenixborn];
    const deck = {
        ...base,
        name: draft.name,
        phoenixborn: [{ id: draft.phoenixborn, count: 1 }],
        cards: draft.cards,
        conjurations: deriveConjurations(
            [draft.phoenixborn, ...draft.cards.map((c) => c.id)],
            cardsById
        ),
        dicepool: draft.dicepool,
        notes: draft.notes
    };
    delete deck.status;

    if (leader?.type === 'Chimera') {
        const single = (id) => (id && cardsById[id] ? [{ id, count: 1 }] : []);
        deck.behaviour = single(leader.behaviourCard);
        deck.ultimate = single(leader.ultimateCard);
    }

    return deck;
}

function hydrateEntries(entries, cardsById, extra = () => ({})) {
    return entries?.map((entry) => {
        const card = Object.assign({}, cardsById?.[entry.id]);
        return { count: entry.count, card, id: entry.id, ...extra(entry, card) };
    });
}

/**
 * Returns the deck with each entry's card data added, and its status. Works on a deck that is
 * already hydrated too. An entry with no card data, or every entry when the decks arrive before
 * the card data, gets an empty `card`, as the lists show decks without waiting for it. Without any
 * card data the status is empty.
 * @param {object} deck
 * @param {Object<string, object>} cardsById
 */
export function hydrateDeck(deck, cardsById) {
    const hydrated = {
        ...deck,
        phoenixborn: hydrateEntries(deck.phoenixborn, cardsById, (e) => ({
            conjurations: e.conjurations
        })),
        behaviour: hydrateEntries(deck.behaviour, cardsById, (e) => ({
            conjurations: e.conjurations
        })),
        ultimate: hydrateEntries(deck.ultimate, cardsById, (e) => ({
            conjurations: e.conjurations
        })),
        cards: hydrateEntries(deck.cards, cardsById, (e, card) => ({
            conjurations: card.conjurations,
            phoenixborn: card.phoenixborn,
            ff: e.ff,
            imageStub: e.imageStub,
            blood: e.blood
        })),
        conjurations: hydrateEntries(deck.conjurations, cardsById)
    };
    const hasCards = Object.keys(cardsById || {}).length > 0;
    hydrated.status = hasCards ? validateDeck(hydrated) : {};

    return hydrated;
}

function hasConjurations(deck) {
    return deck.cards
        .concat(deck.phoenixborn)
        .flatMap((c) => c.card.conjurations || [])
        .every((conj) => deck.conjurations.some((c) => c.id === conj.stub));
}

const sumCounts = (entries) => entries.reduce((acc, e) => acc + e.count, 0);

/**
 * Whether a hydrated deck is legal to play, and which rules it breaks.
 */
export function validateDeck(deck) {
    const isChimera = deck.mode === 'chimera';
    const hasPhoenixborn = deck.phoenixborn.length === 1;
    const legalCardCount = isChimera ? 18 : 30;
    const numDice = isChimera ? 5 : 10;
    const tenDice = numDice === sumCounts(deck.dicepool || []);

    const pbName = deck.phoenixborn[0]?.card.name;
    const uniqueCards = deck.cards.filter((c) => c.card.phoenixborn);
    const validUniques =
        // none for other Phoenixborn
        uniqueCards.every((c) => c.card.phoenixborn === pbName) &&
        // at most 3, except in the one collection format, where all are allowed
        (sumCounts(uniqueCards) <= 3 || deck.format === 'onecollection');
    const uniques = !hasPhoenixborn || validUniques;

    const cardCount = sumCounts(deck.cards);
    const maxThree = !deck.cards.some((c) => c.count > maxCopies);
    let aspectCheck = true;
    if (isChimera) {
        const bloodCount = (blood) => sumCounts(deck.cards.filter((c) => c.card.blood === blood));
        aspectCheck = bloodCount(1) === 9 && bloodCount(2) === 9;
    }

    const conjurationsOk = hasConjurations(deck);
    // no chimera or Dragonborn cards in a player's deck
    const playerCards =
        ['chimera', 'dragonborn'].includes(deck.mode) ||
        [...deck.cards, ...deck.phoenixborn, ...(deck.conjurations || [])].every((c) =>
            isForDeckKind(c.card, false)
        );
    // a warning, not a rule: the game uses the first five marked
    const firstFiveCount = deck.cards.filter((c) => c.ff).length;

    return {
        firstFiveCount,
        firstFive: firstFiveCount <= firstFiveSize,
        basicRules: hasPhoenixborn && cardCount === legalCardCount,
        cardCount,
        legalCardCount,
        phoenixbornCount: deck.phoenixborn.length,
        maxThree,
        legalToPlay:
            hasPhoenixborn &&
            cardCount === legalCardCount &&
            conjurationsOk &&
            maxThree &&
            aspectCheck &&
            tenDice &&
            uniques &&
            playerCards,
        hasConjurations: conjurationsOk,
        uniques,
        tenDice,
        aspectCheck,
        playerCards
    };
}
