// Filters for the card browsers (CardsPage and the deck editor's browse mode). Dependency-free so test/client can load it.

// The magics a card's dice can show, in the order the filter shows them
export const magicFilters = [
    'basic',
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

// The card type filters, as on ashes.live: Conjuration covers conjured alterations too
export const cardTypeFilters = [
    { value: 'Ally', label: 'Ally', types: ['Ally'] },
    { value: 'Action Spell', label: 'Action Spell', types: ['Action Spell'] },
    { value: 'Reaction Spell', label: 'Reaction Spell', types: ['Reaction Spell'] },
    { value: 'Alteration Spell', label: 'Alteration Spell', types: ['Alteration Spell'] },
    { value: 'Ready Spell', label: 'Ready Spell', types: ['Ready Spell'] },
    {
        value: 'Conjuration',
        label: 'Conjuration',
        types: ['Conjuration', 'Conjured Alteration Spell']
    },
    { value: 'Phoenixborn', label: 'Phoenixborn', types: ['Phoenixborn'] }
];

// altDice has both magics of a parallel cost ("charm or sympathy"), which dice may leave out
const cardMagics = (card) => [...(card.dice || []), ...(card.altDice || [])];

/**
 * The cards to show. Within the magic and type filters a card matches any selected value;
 * an empty selection doesn't filter. Restricted cards are left out unless includeRestricted.
 * @param {object[]} cards card data, as in state.cards.cards
 * @param {{ deckType?: string, searchText?: string, magics?: string[], types?: string[],
 *     includeRestricted?: boolean }} filter
 */
export function filterCards(
    cards,
    { deckType = 'player', searchText = '', magics = [], types = [], includeRestricted = false }
) {
    const search = searchText.trim().toLowerCase();
    const cardTypes = new Set(
        cardTypeFilters.filter((f) => types.includes(f.value)).flatMap((f) => f.types)
    );

    return cards.filter(
        (c) =>
            (includeRestricted || !c.restricted) &&
            (c.deckType || 'player') === deckType &&
            !c.stub.includes('ultimate') &&
            !c.stub.includes('behaviour') &&
            (!search || c.name.toLowerCase().includes(search)) &&
            (magics.length === 0 || cardMagics(c).some((d) => magics.includes(d))) &&
            (cardTypes.size === 0 || cardTypes.has(c.type))
    );
}
