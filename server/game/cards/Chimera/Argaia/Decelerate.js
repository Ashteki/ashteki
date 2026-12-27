const { CardType } = require('../../../../constants');
const AspectCard = require('../../../solo/AspectCard');

class Decelerate extends AspectCard {
    setupCardAbilities(ability) {
        super.setupCardAbilities(ability);

        this.forcedReaction({
            title: 'Decelerate',
            when: {
                // once the action or spell has resolved: a cancelled one is refunded and doesn't count
                onAbilityResolved: (event, context) =>
                    event.context.player === context.player.opponent &&
                    !event.context.preThenEvent &&
                    (this.spentSideAction(event.context) ||
                        this.playedReactionSpell(event.context)),
                onMeditated: (event, context) =>
                    event.player === context.player.opponent && event.count > 0
            },
            gameAction: ability.actions.discardTopOfDeck((context) => ({
                target: context.player.opponent
            }))
        });
    }

    spentSideAction(context) {
        // a cost of a main or side action records the choice in actionType
        return !!context.costs.actions?.side || context.costs.actionType === 'side';
    }

    playedReactionSpell(context) {
        // not the later triggers of a lasting effect that a reaction spell left behind
        return (
            context.source.type === CardType.ReactionSpell &&
            !context.ability.isLastingAbilityTrigger
        );
    }
}

Decelerate.id = 'decelerate';

module.exports = Decelerate;
