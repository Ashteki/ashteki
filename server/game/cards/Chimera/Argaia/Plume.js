const AspectCard = require('../../../solo/AspectCard');

class Plume extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Plume',
            when: {
                onAttackersDeclared: (event, context) =>
                    event.attackingPlayer === context.source.controller &&
                    event.attackers.includes(context.source)
            },
            gameAction: ability.actions.attachConjuredAlteration((context) => ({
                target: context.source,
                conjuredAlteration: 'red-feather'
            }))
        });
    }
}

Plume.id = 'plume';

module.exports = Plume;
