const AspectCard = require('../../../solo/AspectCard');

class SmolderingRage extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Smoldering Rage',
            inexhaustible: true,
            when: {
                onAttackersDeclared: (event, context) =>
                    event.attackingPlayer === context.source.controller &&
                    event.attackers.includes(context.source),
                onRoundEnded: () => true
            },
            gameAction: ability.actions.discardTopOfDeck((context) => ({
                target: context.player.opponent
            }))
        });
    }
}

SmolderingRage.id = 'smoldering-rage';

module.exports = SmolderingRage;
