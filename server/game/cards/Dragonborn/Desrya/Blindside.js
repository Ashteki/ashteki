const AbilityDsl = require('../../../abilitydsl');
const ConjuredReactionCard = require('../../../solo/ConjuredReactionCard');

class Blindside extends ConjuredReactionCard {
    getReactionProperties() {
        return {
            gameAction: AbilityDsl.actions.orderedAoE((context) => ({
                target: context.player.opponent.unitsInPlay.filter((unit) => !unit.isAttacker),
                gameAction: AbilityDsl.actions.dealDamage({ amount: 1 }),
                promptTitle: 'Blindside'
            }))
        };
    }
}

Blindside.id = 'blindside';

module.exports = Blindside;
