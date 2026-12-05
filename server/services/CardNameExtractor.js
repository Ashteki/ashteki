const cardData = require('../../data/cards/all-cards.json');

const cardNames = [...new Set(cardData.results.map((card) => card.name))]
    .sort((a, b) => b.length - a.length);

function extractCardName(playText) {
    const text = playText.trim();
    const cardName = cardNames.find((name) => text === name || text.startsWith(name + ' '));

    if (cardName) {
        return cardName;
    }

    return text
        .replace(/\s+(?:attaching it to|and it is discarded|to)\s+[\s\S]*$/i, '')
        .trim();
}

module.exports = extractCardName;
