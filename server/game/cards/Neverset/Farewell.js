const { BattlefieldTypes, Level, Magic } = require('../../../constants.js');
const Card = require('../../Card.js');

// X, the number of dice returned to pay for the spell, once they are chosen
function chosenX(context) {
    const costs = context.event && context.event.context && context.event.context.costs;
    return costs && costs.returnDice ? costs.returnDice.length : undefined;
}

// before the dice are chosen (a bot checking the spell can be played): the most X its ready
// charm class or power dice could pay
function affordableX(player) {
    return player.dice.filter(
        (die) => !die.exhausted && die.magic === Magic.Charm && die.level !== Level.Basic
    ).length;
}

class Farewell extends Card {
    setupCardAbilities(ability) {
        this.preventAutoDice = true;

        this.play({
            target: {
                activePromptTitle: (context) =>
                    'Choose a unit with ' + chosenX(context) + ' life to discard',
                cardCondition: (card, context) => {
                    const x = chosenX(context);
                    return x === undefined
                        ? card.life >= 1 && card.life <= affordableX(context.player)
                        : card.life === x;
                },
                cardType: BattlefieldTypes,
                controller: 'opponent',
                gameAction: ability.actions.discard()
            },
            then: (context) => ({
                gameAction: ability.actions.discardTopOfDeck({
                    amount: chosenX(context)
                })
            })
        });
    }
}

Farewell.id = 'farewell';

module.exports = Farewell;
