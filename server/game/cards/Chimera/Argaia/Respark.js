const AspectCard = require('../../../solo/AspectCard');

class Respark extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Respark',
            inexhaustible: true,
            when: {
                onRoundEnded: () => true
            },
            gameAction: ability.actions.addToThreatZone({ amount: 1 })
        });

        this.destroyed({
            title: 'Respark',
            inexhaustible: true,
            gameAction: ability.actions.addToThreatZone({ amount: 1 })
        });
    }
}

Respark.id = 'respark';

module.exports = Respark;
