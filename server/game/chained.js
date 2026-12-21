/**
 * The Chained List: a card on it cannot be in a player's first five or be played in the first
 * round of the game, and a conjuration on it cannot be brought into play in the first round.
 * The card data marks these cards isChained (AshesCardService); the bot obeys the rule
 * (game/solo/BotChained.js).
 */
const ChainedList = [
    'eras-end',
    'explosive-growth',
    'golden-veil',
    'hypnotize',
    'meteor',
    'psychic-vampire',
    'river-skald',
    'silver-paladin',
    'summon-shining-hydra',
    'take-to-the-skies'
];

function isChained(stub) {
    return ChainedList.includes(stub);
}

module.exports = { ChainedList, isChained };
