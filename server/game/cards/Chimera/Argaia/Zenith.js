const { AspectTypes } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class Zenith extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        // the same event as the end of the round, but only this battlefield's aspects respond to it
        this.entersPlay({
            title: 'Zenith',
            gameAction: ability.actions.raiseEvent((context) => ({
                eventName: 'onRoundEnded',
                snapshot: true,
                cardCondition: (card) =>
                    AspectTypes.includes(card.type) && card.controller === context.player
            }))
        });
    }
}

Zenith.id = 'zenith';

module.exports = Zenith;
