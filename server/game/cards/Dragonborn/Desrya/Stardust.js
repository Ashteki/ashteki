const AspectCard = require('../../../solo/AspectCard');

class Stardust extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.defender();

        this.destroyed({
            title: 'Stardust 2',
            inexhaustible: true,
            target: {
                activePromptTitle: (context) =>
                    this.getLowerCount(context) === 1
                        ? 'Choose a die to lower'
                        : 'Choose 2 dice to lower',
                player: 'opponent',
                targetsPlayer: true,
                toSelect: 'die',
                mode: 'exactly',
                numDice: (context) => this.getLowerCount(context),
                owner: 'opponent',
                gameAction: ability.actions.lowerDie()
            },
            // lowering only 1 die, as they have no more, still costs the damage
            then: {
                alwaysTriggers: true,
                condition: (context) => context.preThenEvent?.context.diceChangeCount !== 2,
                gameAction: ability.actions.dealDamage((context) => ({
                    target: context.player.opponent.phoenixborn
                }))
            }
        });
    }

    getLowerCount(context) {
        return Math.min(2, context.player.opponent.activeNonBasicDiceCount);
    }
}

Stardust.id = 'stardust';

module.exports = Stardust;
