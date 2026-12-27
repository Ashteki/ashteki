const { AspectTypes } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class RedGifts extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.defender();

        this.entersPlay({
            title: 'Red Gifts',
            target: {
                mode: 'auto',
                aim: 'left',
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

RedGifts.id = 'red-gifts';

module.exports = RedGifts;
