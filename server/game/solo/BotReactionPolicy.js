const { CardType } = require('../../constants');
const Dice = require('../dice');
const BotActionScorer = require('./BotActionScorer');

/**
 * The bot's reactions and interrupts: which, if any, of the triggered abilities an ability
 * window offers it to use (profile setting scoredReactions), and the dice to keep back for a
 * reaction spell it holds (reserveReactionDice).
 */
class BotReactionPolicy {
    constructor(player, scorer = new BotActionScorer(player)) {
        this.player = player;
        this.scorer = scorer;
    }

    /**
     * @param {Object[]} choices - the TriggeredAbilityContexts the window offers the bot
     * @returns {Object|null} the context to resolve, or null to pass
     */
    choose(choices) {
        if (!(this.player.profile && this.player.profile.scoredReactions)) {
            return choices[0] || null;
        }

        let best = null;
        for (const context of choices) {
            const score = this.scorer.scoreTriggered(context);
            if (score > 0 && (!best || score > best.score)) {
                best = { context, score };
            }
        }

        return best ? best.context : null;
    }

    /**
     * The dice to pay a cost with: those Dice.matchDice picks, but keeping back the dice for a
     * reaction spell in hand when the cost can be paid without them.
     * @param {Object[]} diceReq - the cost's dice requirements
     * @param {Object} context - the context of the ability being paid for
     * @returns {Object[]} the dice to spend
     */
    chooseCostDice(diceReq, context) {
        const dice = Dice.matchDice(this.player.dice, diceReq, true);
        if (!(this.player.profile && this.player.profile.reserveReactionDice)) {
            return dice;
        }

        const reserved = this.reactionDice(context && context.source);
        if (reserved.length === 0) {
            return dice;
        }

        const others = Dice.matchDice(
            this.player.dice.filter((die) => !reserved.includes(die)),
            diceReq,
            true
        );
        return others.length === Dice.getRequiredCount(diceReq) ? others : dice;
    }

    /**
     * The dice that would pay for a reaction spell in hand: one reaction spell can be played a
     * turn, so the dice for the first one the pool can pay for.
     * @param {Object} [except] - the card being paid for, which is not kept back for
     */
    reactionDice(except) {
        for (const card of this.player.hand) {
            if (card === except || card.type !== CardType.ReactionSpell) {
                continue;
            }

            for (const ability of card.abilities.reactions) {
                const context = ability.createContext(this.player);
                const diceReq = (ability.cost || [])
                    .filter((cost) => typeof cost.getDiceReq === 'function')
                    .flatMap((cost) => cost.getDiceReq(context));
                if (diceReq.length === 0) {
                    continue;
                }

                const dice = Dice.matchDice(this.player.dice, diceReq, true);
                if (dice.length === Dice.getRequiredCount(diceReq)) {
                    return dice;
                }
            }
        }

        return [];
    }
}

module.exports = BotReactionPolicy;
