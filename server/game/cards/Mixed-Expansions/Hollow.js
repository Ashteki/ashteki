const Dice = require('../../dice.js');
const Card = require('../../Card.js');

class Hollow extends Card {
    setupCardAbilities(ability) {
        this.entersPlay({
            title: 'Hex 2',
            target: {
                targetsPlayer: true,
                toSelect: 'die',
                mode: 'upTo',
                numDice: 2,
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

Hollow.id = 'hollow';

module.exports = Hollow;
