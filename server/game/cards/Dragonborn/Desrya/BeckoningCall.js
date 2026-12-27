const AspectCard = require('../../../solo/AspectCard');

class BeckoningCall extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.entersPlay({
            target: {
                toSelect: 'player',
                autoTarget: (context) => context.player.opponent,
                gameAction: ability.actions.delayedEffect((context) => ({
                    when: {
                        onBeginTurn: (event) => event.player === context.player.opponent
                    },
                    gameAction: ability.actions.lastingEffect({
                        targetController: 'opponent',
                        effect: ability.effects.mustAttack('spendMain'),
                        until: {
                            onTurnEnded: (event) => event.player === context.player.opponent
                        }
                    })
                }))
            },
            effect: 'force {1} to attack with their next main action',
            effectArgs: (context) => context.player.opponent
        });
    }
}

BeckoningCall.id = 'beckoning-call';

module.exports = BeckoningCall;
