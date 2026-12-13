const { PhoenixbornTypes } = require('../../../constants.js');
const Card = require('../../Card.js');

class LethalBlade extends Card {
    setupCardAbilities(ability) {
        this.whileAttached({
            condition: (context) => {
                if (!context.game.attackState || context.source.exhausted) {
                    return false;
                }

                // in battle with a phoenixborn: attacking an unblocked pb, or guarded by a pb
                const opponent = context.game.attackState.getBattleOpponent(context.source.parent);
                return !!opponent && PhoenixbornTypes.includes(opponent.type);
            },
            effect: ability.effects.modifyAttack(this.getAbilityNumeric(2))
        });
    }
}

LethalBlade.id = 'lethal-blade';

module.exports = LethalBlade;
