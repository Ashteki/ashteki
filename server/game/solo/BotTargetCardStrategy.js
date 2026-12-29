const _ = require('underscore');

const BotChoicePolicy = require('./BotChoicePolicy');
const BotPairedTargets = require('./BotPairedTargets');

/**
 * Chooses the cards a bot's ability targets (AbilityTargetCard asks it instead of prompting).
 */
class BotTargetCardStrategy {
    constructor(player, policy = new BotChoicePolicy(player)) {
        this.player = player;
        this.policy = policy;
    }

    execute(abilityTarget, context) {
        if (!(this.player.profile && this.player.profile.smartTargets)) {
            return this.executeBaseline(abilityTarget, context);
        }

        const selector = abilityTarget.selector;
        // shuffled, so cards that score the same are chosen at random
        const legal = _.shuffle(selector.getAllLegalTargets(context));
        const paired =
            BotPairedTargets.isSecond(abilityTarget) || BotPairedTargets.secondOf(abilityTarget);
        const ranked = paired
            ? this.policy.rankPairTarget(abilityTarget, legal, context)
            : this.policy.rankTargets(
                  [].concat(abilityTarget.properties.gameAction || []),
                  legal,
                  context,
                  abilityTarget.name
              );

        // the best cards, while they are worth choosing or the target needs more
        const chosen = [];
        for (const { card, score } of ranked) {
            if (selector.hasReachedLimit(chosen, context)) {
                break;
            }

            if (score <= 0 && selector.hasEnoughSelected(chosen, context)) {
                break;
            }

            chosen.push(card);
        }

        // ranking read the game actions with each card in turn as the target, which leaves the
        // last one on them: an optional target left empty would then act on that card, as
        // GameAction.update keeps a target whose default comes out undefined (Umbral Acrobat's
        // Invert crashed this way). The engine resets them when a player skips a target
        abilityTarget.resetGameActions();

        // set as a player's choice is: one card for a single-card target, otherwise an array
        // (even of one card, or none); an optional target left empty stays unset, as when a
        // player skips it
        if (chosen.length > 0 || !abilityTarget.properties.optional) {
            abilityTarget.setSelected(context, selector.formatSelectParam(chosen));
        }

        return true;
    }

    // the first version: at random, or by value for cards that ask for it
    executeBaseline(abilityTarget, context) {
        if (context.source.targetPriority === 'value') {
            abilityTarget.doOrderedSelection(context, (a, b) =>
                a.attack + a.life > b.attack + b.life ? -1 : 0
            );

            return true;
        }

        abilityTarget.doRandomSelection(context);

        return true;
    }
}

module.exports = BotTargetCardStrategy;
