const { Magic } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class Sunburst extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.entersPlay({
            title: 'Sunburst',
            effect: 'raise 2 basic dragon dice',
            // one at a time: the second raise carries on after a reset, with the reset dice
            gameAction: ability.actions.sequentialForEach({
                num: 2,
                action: ability.actions.raiseDie((context) => ({
                    target: context.player.getBasicDice(Magic.Dragon, 1),
                    showMessage: true
                }))
            }),
            then: (context) => {
                // read before the dice are raised; the condition is read after
                const statusBefore = context.player.phoenixborn.status;
                return {
                    condition: (context) => context.player.phoenixborn.status > statusBefore,
                    gameAction: ability.actions.dealDamage((context) => ({
                        target: context.player.opponent.phoenixborn
                    }))
                };
            }
        });
    }
}

Sunburst.id = 'sunburst';

module.exports = Sunburst;
