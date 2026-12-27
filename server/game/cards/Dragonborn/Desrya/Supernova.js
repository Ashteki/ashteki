const AspectCard = require('../../../solo/AspectCard');

class Supernova extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.statusAbility({
            log: 'last',
            gameAction: ability.actions.conditional({
                condition: (context) => context.source.status === 0,
                trueGameAction: ability.actions.orderedAoE((context) => ({
                    target: context.player.opponent.unitsInPlay,
                    gameAction: ability.actions.dealDamage({ amount: 1 }),
                    promptTitle: 'Supernova'
                }))
            }),
            // only follows the damage, so not while status tokens are left
            then: {
                gameAction: ability.actions.discardTopOfDeck((context) => ({
                    target: context.player.opponent,
                    amount: 2
                }))
            }
        });
    }
}

Supernova.id = 'supernova';

module.exports = Supernova;
