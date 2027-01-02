const { loadCards } = require('./CardDataLoader.js');

const cardNames = [...new Set(loadCards().map((card) => card.name))].sort(
    (a, b) => b.length - a.length
);

function extractCardName(playText) {
    const text = playText.trim();
    const cardName = cardNames.find((name) => text === name || text.startsWith(name + ' '));

    if (cardName) {
        return cardName;
    }

    return text.replace(/\s+(?:attaching it to|and it is discarded|to)\s+[\s\S]*$/i, '').trim();
}

module.exports = extractCardName;
