const AspectCard = require('../../../solo/AspectCard');

class BurningSand extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Burning Sand',
            inexhaustible: true,
            when: {
                onRoundEnded: () => true
            },
            target: {
                ignoreTargetCheck: true,
                autoTarget: (context) => context.player.opponent.unitsInPlay,
                gameAction: ability.actions.orderedAoE({
                    gameAction: ability.actions.dealDamage({ amount: 1 }),
                    promptTitle: 'Burning Sand'
                })
            }
        });
    }
}

BurningSand.id = 'burning-sand';

module.exports = BurningSand;
