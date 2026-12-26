const Card = require('../../Card.js');

class Hostage extends Card {
    setupCardAbilities(ability) {
        this.whileAttached({
            inexhaustible: true,
            effect: [
                ability.effects.exhausted(),
                ability.effects.cannotBeAttackTarget(),
                ability.effects.modifyRecover(-2)
            ]
        });

        this.action({
            title: 'Ransom',
            cost: [ability.costs.mainAction(), ability.costs.chosenDiscard()],
            gameAction: [
                ability.actions.discard({ target: this }),
                ability.actions.draw((context) => {
                    return { target: context.source.owner, amount: 1 };
                })
            ]
        });
    }

    canAttach(card, context) {
        return super.canAttach(card, context) && card.controller !== context.player;
    }
}

Hostage.id = 'hostage';

module.exports = Hostage;
