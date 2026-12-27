const AspectCard = require('../../../solo/AspectCard');

class Requiem extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedInterrupt({
            title: 'Requiem',
            when: {
                onAttackersDeclared: (event, context) => event.attackers.includes(context.source)
            },
            condition: (context) => this.getExhausted(context).length > 0,
            effect: 'deal 2 damage to all exhausted units and Phoenixborn',
            gameAction: ability.actions.orderedAoE((context) => ({
                target: this.getExhausted(context),
                gameAction: ability.actions.dealDamage({ amount: 2 }),
                promptTitle: 'Requiem'
            }))
        });
    }

    getExhausted(context) {
        const opponent = context.player.opponent;
        return [...opponent.unitsInPlay, opponent.phoenixborn].filter((card) => card.exhausted);
    }
}

Requiem.id = 'requiem';

module.exports = Requiem;
