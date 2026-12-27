const Card = require('../../../Card.js');

class RedFeather extends Card {
    setupCardAbilities(ability) {
        this.whileAttached({
            inexhaustible: true,
            effect: [
                ability.effects.modifyLife(1),
                ability.effects.gainAbility('forcedInterrupt', {
                    autoResolve: true,
                    inexhaustible: true,
                    title: 'Red Feather 1',
                    when: {
                        onRoundEnded: () => true
                    },
                    target: {
                        autoTarget: (context) => context.player.opponent.phoenixborn,
                        gameAction: ability.actions.addDamageToken({
                            amount: 1,
                            showMessage: true
                        })
                    }
                })
            ]
        });
    }
}

RedFeather.id = 'red-feather';

module.exports = RedFeather;
