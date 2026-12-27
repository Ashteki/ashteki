const AspectCard = require('../../../solo/AspectCard');

class Paradox extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.statusAbility({
            title: 'Paradox',
            log: 'each',
            gameAction: ability.actions.discardFromTopCards((context) => ({
                target: context.player.opponent,
                amount: 2
            }))
        });
    }
}

Paradox.id = 'paradox';

module.exports = Paradox;
