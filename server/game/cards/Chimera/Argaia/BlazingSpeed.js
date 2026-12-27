const AspectCard = require('../../../solo/AspectCard');

class BlazingSpeed extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.entersPlay({
            title: 'Blazing Speed',
            inexhaustible: true,
            gameAction: ability.actions.takeExtraTurn((context) => ({
                target: context.player
            }))
        });
    }
}

BlazingSpeed.id = 'blazing-speed';

module.exports = BlazingSpeed;
