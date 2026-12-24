// Deck tags: the choice of chip above the deck list, and changes to a deck's tags. The server
// cleans tags the same way when it saves them (AshesDeckService.normalizeTags).

export const MaxTags = 20;
export const MaxTagLength = 30;

// The chip choices that aren't a tag. A tag choice is 'tag:' and the tag's name.
export const AllDecks = 'all';
export const Favourites = 'favourites';
export const Untagged = 'untagged';

export const tagChoice = (name) => `tag:${name}`;

// The tag a choice is for, or null
export function choiceTag(choice) {
    return typeof choice === 'string' && choice.startsWith('tag:') ? choice.slice(4) : null;
}

// The deck list filters for a choice, to add to the name and phoenixborn filters
export function choiceFilters(choice) {
    const tag = choiceTag(choice);
    return [
        { name: 'favourite', value: choice === Favourites },
        { name: 'tag', value: tag || '' },
        { name: 'untagged', value: choice === Untagged }
    ];
}

// The choice itself while it still picks something, else all decks (a tag no deck has now, or
// a choice remembered from before that no longer makes sense)
export function validChoice(choice, tagCounts) {
    if (choice === Favourites || choice === Untagged) {
        return choice;
    }

    const tag = choiceTag(choice);
    if (tag !== null && tagCounts?.tags?.some((t) => t.name === tag)) {
        return choice;
    }

    return AllDecks;
}

// A tag as it would be saved: trimmed, each run of spaces made one, and not too long
export function cleanTag(name) {
    return String(name ?? '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, MaxTagLength)
        .trim();
}

const sameTag = (a, b) => a.toLowerCase() === b.toLowerCase();

// The tags with one more. An existing tag spelt differently (Testing for testing) is used as it
// is spelt in knownTags, so one tag doesn't become two.
export function addTag(tags, name, knownTags = []) {
    const clean = cleanTag(name);
    if (!clean || tags.length >= MaxTags || tags.some((t) => sameTag(t, clean))) {
        return tags;
    }

    return [...tags, knownTags.find((t) => sameTag(t, clean)) || clean];
}

export function removeTag(tags, name) {
    return tags.filter((t) => t !== name);
}

// The known tags that match what is typed, and whether it would make a new tag
export function matchTags(knownTags, typed) {
    const clean = cleanTag(typed).toLowerCase();
    const matches = knownTags.filter((t) => t.toLowerCase().includes(clean));
    const isNew = clean !== '' && !knownTags.some((t) => t.toLowerCase() === clean);

    return { matches, isNew };
}

// Each tag's colour, picked from its name so it is always the same. All are light enough for the
// dark background.
const colours = [
    '#d9a520',
    '#2fa3c7',
    '#3fb877',
    '#d9559f',
    '#9b6fe0',
    '#e07a3f',
    '#5b8def',
    '#b8c23a'
];

export function tagColour(name) {
    let hash = 0;
    for (const ch of String(name).toLowerCase()) {
        hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    }

    return colours[hash % colours.length];
}
