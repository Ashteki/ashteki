// the cards whose ability copies a conjuration its player controls until the end of the turn
// (the target, then destroyed), by stub: Hope Everthorn's Duplicate
const Copiers = ['hope-everthorn'];

/**
 * Copies of a unit that last until the end of the turn. A copy never blocks and is gone before
 * the opponent's turn, so it is worth only what it does this turn: its enters-play ability, what
 * its destruction sets off (Salamander Monk's spirit), and what it adds to an attack.
 */
class BotTurnCopy {
    static on(player) {
        return !!(player.profile && player.profile.turnCopies);
    }

    // whether the card's ability makes such a copy
    static isCopier(card) {
        return !!card && Copiers.includes(card.id);
    }

    // whether a unit in play is such a copy
    static isCopy(unit) {
        return !!(unit && unit.tokens && unit.tokens.duplicate);
    }

    /**
     * What a copy of one of the bot's conjurations would be worth.
     * @param {Object} player - the bot
     * @param {Object} card - the conjuration to copy
     * @returns {{lasting: number, attack: number}} lasting: what is left once it is gone, attack
     *   or not; attack: what it adds to the best attack this turn. Both 0 when no copy can come
     *   into play
     */
    static value(player, card) {
        const copy = player.archives.find((c) => c.id === card.id);
        if (!copy || player.isBattlefieldFull()) {
            return { lasting: 0, attack: 0 };
        }

        // not required above, as the scorer requires this module
        const BotActionScorer = require('./BotActionScorer');
        const { value, exhausted } = new BotActionScorer(player).copyEffects(copy);
        return { lasting: value, attack: exhausted ? 0 : attackAdded(player, copy) };
    }
}

// the best attack with the copy among the bot's units, less the best without
function attackAdded(player, copy) {
    const profile = player.profile;
    if (!profile.plannedAttack || !player.actions.main) {
        return 0;
    }

    const BotAttackPlanner = require('./BotAttackPlanner');
    const planner = BotAttackPlanner.forProfile(player);
    const mayAttack = (u) => u.attack > 0 || planner.groupTactics(u) > 0;
    // the copy as it will be in play, which the planner knows by its token
    const unit = Object.create(copy, {
        tokens: { value: { ...copy.tokens, duplicate: 1 }, enumerable: true }
    });
    if (!mayAttack(unit)) {
        return 0;
    }

    const best = (attackers) =>
        Math.max(
            0,
            ...planner
                .guardLethal([
                    ...planner.unitAttacks(attackers.filter((u) => u.attack > 0)),
                    ...planner.pbAttacks(attackers)
                ])
                .map((option) => option.score)
        );
    const others = player.unitsInPlay.filter((u) => u.canAttack() && mayAttack(u));
    const added = best([...others, unit]) - best(others);
    return Math.max(0, added) * (profile.attackWeight || 1);
}

module.exports = BotTurnCopy;
