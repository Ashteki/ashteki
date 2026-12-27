// Groups a deck's cards by type for the deck list, in the order the list shows them.
// Every card ends up in a group, so the counts shown always add up to the deck's card count:
// a card of another type gets a group of its own, after the usual ones, and a card that isn't
// in the card data (its id is unknown) goes in an 'Unknown card' group.

export const groupOrder = [
    'Ready Spell',
    'Ally',
    'Alteration Spell',
    'Action Spell',
    'Reaction Spell',
    'Conjuration',
    '1 Blood Aspect',
    '2 Blood Aspect',
    'Conjured Alteration Spell',
    'Conjured Aspect',
    'Conjured Reaction Spell'
];

export const unknownGroup = 'Unknown card';

function groupName(card) {
    if (!card.card || !card.card.type) {
        return unknownGroup;
    }

    return card.card.blood ? `${card.card.blood} Blood ${card.card.type}` : card.card.type;
}

/**
 * @param {{ id: string, count: number|string, card?: { type?: string, blood?: number } }[]} deckCards
 * @returns {{ name: string, cards: object[], count: number }[]} the non-empty groups, cards sorted by id
 */
export function groupDeckCards(deckCards) {
    const groups = new Map();
    for (const card of deckCards || []) {
        const name = groupName(card);
        if (!groups.has(name)) {
            groups.set(name, []);
        }
        groups.get(name).push(card);
    }

    const others = [...groups.keys()].filter((name) => !groupOrder.includes(name)).sort();
    return [...groupOrder, ...others]
        .filter((name) => groups.has(name))
        .map((name) => {
            const cards = groups.get(name).sort((a, b) => (a.id > b.id ? 1 : -1));
            return {
                name,
                cards,
                count: cards.reduce((acc, card) => acc + parseInt(card.count), 0)
            };
        });
}
