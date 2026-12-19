const Dice = require('../../dice.js');
const Card = require('../../Card.js');

class StormSpirit extends Card {
    setupCardAbilities(ability) {
        this.entersPlay({
            title: 'Hex 1',
            target: {
                targetsPlayer: true,
                toSelect: 'die',
                mode: 'upTo',
                numDice: 1,
                owner: 'opponent',
                gameAction: ability.actions.lowerDie()
            },
            message: '{0} uses {1} to lower {2}',
            messageArgs: (context) => [
                context.player,
                context.source,
                Dice.changeMessage(context.game, context.target)
            ]
        });
    }
}

StormSpirit.id = 'storm-spirit';

module.exports = StormSpirit;
