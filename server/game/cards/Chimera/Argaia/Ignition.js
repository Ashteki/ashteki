const { AspectTypes } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class Ignition extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.statusAbility({
            title: 'Ignition',
            log: 'each',
            target: {
                mode: 'auto',
                aim: 'right',
                controller: 'self',
                cardType: AspectTypes,
                cardCondition: (card) => !card.upgrades.some((u) => u.id === 'red-feather'),
                gameAction: ability.actions.attachConjuredAlteration({
                    conjuredAlteration: 'red-feather'
                })
            }
        });
    }
}

Ignition.id = 'ignition';

module.exports = Ignition;
