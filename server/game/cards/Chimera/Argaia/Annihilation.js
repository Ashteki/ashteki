const AspectCard = require('../../../solo/AspectCard');

class Annihilation extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Annihilation',
            inexhaustible: true,
            when: {
                onRoundEnded: () => true
            },
            target: {
                mode: 'auto',
                aim: 'left',
                gameAction: ability.actions.destroy({ showAlert: true })
            }
        });
    }
}

Annihilation.id = 'annihilation';

module.exports = Annihilation;
