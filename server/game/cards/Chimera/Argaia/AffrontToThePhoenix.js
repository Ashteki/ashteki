const AspectCard = require('../../../solo/AspectCard');

class AffrontToThePhoenix extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Kill',
            inexhaustible: true,
            when: {
                onRoundEnded: () => true
            },
            target: {
                activePromptTitle: 'Choose a die to remove from the game',
                player: 'opponent',
                toSelect: 'die',
                owner: 'opponent',
                gameAction: ability.actions.removeDieFromGame({ showMessage: true })
            }
        });
    }
}

AffrontToThePhoenix.id = 'affront-to-the-phoenix';

module.exports = AffrontToThePhoenix;
