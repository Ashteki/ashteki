const fs = require('fs');
const path = require('path');

const defaultDirectory = path.join(__dirname, '../../data/cards');

/**
 * Reads every data/cards/*.json pack file. Each card gets the pack's deckType and releaseDate,
 * and cards that share a name with another card get " (<pack_code>)" added to their name.
 */
function loadCards(directory = defaultDirectory) {
    const files = fs
        .readdirSync(directory)
        .filter((file) => file.endsWith('.json'))
        .sort();
    let cards = [];

    for (const file of files) {
        const pack = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
        for (const card of pack.results) {
            if (pack.deckType) {
                card.deckType = pack.deckType;
            }

            if (Object.prototype.hasOwnProperty.call(pack, 'releaseDate')) {
                card.releaseDate = pack.releaseDate;
            }

            cards.push(card);
        }
    }

    const nameCounts = {};
    for (const card of cards) {
        nameCounts[card.name] = (nameCounts[card.name] || 0) + 1;
    }

    for (const card of cards) {
        if (nameCounts[card.name] > 1) {
            card.name = card.name + ' (' + card.pack_code + ')';
        }
    }

    return cards;
}

module.exports = { loadCards };
