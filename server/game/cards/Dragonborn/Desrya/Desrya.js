const DragonbornCard = require('../../../solo/DragonbornCard');

class Desrya extends DragonbornCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedReaction({
            title: 'Deceive',
            inexhaustible: true,
            when: {
                onAttackersDeclared: (event, context) =>
                    event.attackingPlayer === context.player.opponent
            },
            cost: ability.costs.loseStatus(1),
            gameAction: ability.actions.resolveConjuredReaction()
        });
    }
}

Desrya.id = 'desrya';

module.exports = Desrya;
