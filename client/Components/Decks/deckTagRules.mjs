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

// Tag colours. The first ten are the most different hues, so a player with few tags gets the
// clearest ones; the second ten are lighter, darker or duller. Each has at least 3:1 contrast
// with the tag background (#2a2430), as a small mark needs.
export const tagPalette = [
    '#e6194b', // red
    '#3cb44b', // green
    '#ffe119', // yellow
    '#4f7cff', // blue
    '#f58231', // orange
    '#b45af2', // purple
    '#42d4f4', // cyan
    '#f032e6', // magenta
    '#bfef45', // lime
    '#fabed4', // pink
    '#2fb5a5', // teal
    '#dcbeff', // lavender
    '#b5763a', // brown
    '#fffac8', // beige
    '#d0487a', // raspberry
    '#aaffc3', // mint
    '#a8a832', // olive
    '#ffd8b1', // apricot
    '#8a9bb5', // slate
    '#a9a9a9' // grey
];

const tagKey = (name) => String(name).toLowerCase();

// The colour of each of the user's tags, by its place among them in alphabetical order (as the
// server sorts them), so the first 20 are all different. Adding a tag can move the colours of the
// tags after it.
export function tagColours(tagNames) {
    const keys = [...new Set(tagNames.map(tagKey))].sort((a, b) =>
        a.localeCompare(b, 'en', { sensitivity: 'base' })
    );

    return new Map(keys.map((key, i) => [key, tagPalette[i % tagPalette.length]]));
}

// A tag's colour from tagColours, or, for a tag not in them yet (one just made, before the
// counts come back), a colour from its name
export function tagColour(name, colours) {
    const colour = colours?.get(tagKey(name));
    if (colour) {
        return colour;
    }

    // FNV-1a, then mixed, so that every letter of the name counts
    let hash = 0x811c9dc5;
    for (const ch of tagKey(name)) {
        hash = Math.imul(hash ^ ch.codePointAt(0), 0x01000193) >>> 0;
    }
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
    hash = (hash ^ (hash >>> 16)) >>> 0;

    return tagPalette[hash % tagPalette.length];
}
