const AbilityDsl = require('../../../abilitydsl');
const ConjuredReactionCard = require('../../../solo/ConjuredReactionCard');

class Wane extends ConjuredReactionCard {
    getReactionProperties() {
        return {
            gameAction: AbilityDsl.actions.cardLastingEffect((context) => ({
                target: context.game.attackState.attackers,
                effect: AbilityDsl.effects.modifyAttack(-1),
                duration: 'untilEndOfTurn'
            }))
        };
    }
}

Wane.id = 'wane';

module.exports = Wane;
