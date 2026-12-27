const { AspectTypes } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class Immaculate extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.defender();

        this.persistentEffect({
            condition: () => !this.exhausted && !this.moribund,
            match: (card) =>
                AspectTypes.includes(card.type) && !card.facedown && card.id !== 'immaculate',
            effect: [
                ability.effects.cannotBeSpellTarget(),
                ability.effects.cannotBeAbilityTarget(),
                ability.effects.cannotBeDicePowerTarget()
            ]
        });
    }
}

Immaculate.id = 'immaculate';

module.exports = Immaculate;
