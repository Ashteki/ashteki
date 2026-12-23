// an effect's value when it is a number (a static effect wraps it in an EffectValue), as
// BotChoicePolicy.numericValue: not required from there, as the policy requires this module
function numericValue(effect) {
    const value = effect.value && effect.value.value !== undefined ? effect.value.value : null;
    return typeof value === 'number' ? value : null;
}

/**
 * What raising one of the bot's units' attack for now adds to its best attack: the best attack
 * the planner sees with the unit boosted, less the best without. A fleeting alteration (Massive
 * Growth) lasts the round, over several turns, so its gain is for an attack at any time in the
 * round; an attack boost for the turn (Full Moon, Strengthen) is gone at the end of the turn, so
 * the turn policy uses one only with an attack it is about to make (BotTurnPolicy.boostFor).
 * @param {Object} player - the bot
 * @param {Object} card - the bot's unit
 * @param {number} attack - the attack it gains
 * @returns {number} the gain, on the attack planner's scale times attackWeight; 0 if none
 */
function attackGain(player, card, attack) {
    const profile = player.profile;
    if (!profile.plannedAttack || attack <= 0 || !card.canAttack()) {
        return 0;
    }

    const BotAttackPlanner = require('./BotAttackPlanner');
    const planner = new BotAttackPlanner(player, {
        pbDamage: profile.pbDamageWeight,
        pbDamageByLife: profile.pbDamageByLife,
        blockCost: profile.blockCost,
        attackerExhaustion: profile.attackerExhaustion,
        lethalGuard: profile.lethalGuard,
        groupTactics: profile.groupTactics,
        unitAbility: profile.unitAbilityValue
    });
    const others = player.unitsInPlay.filter((u) => u !== card && u.canAttack() && u.attack > 0);
    const best = (attackers) =>
        Math.max(
            0,
            ...[...planner.unitAttacks(attackers), ...planner.pbAttacks(attackers)].map(
                (option) => option.score
            )
        );
    const without = best(card.attack > 0 ? [...others, card] : others);
    // the unit as it would attack: the planner reads its attack, the rest from the card
    const boosted = Object.create(card, {
        attack: { value: Math.max(0, card.attack + attack), enumerable: true }
    });
    // the unit is worth what it is without the boost, which is gone by the end of the turn or
    // the round: losing it costs no more for the attack it was given
    const value = planner.value.bind(planner);
    planner.value = (unit) => value(unit === boosted ? card : unit);
    const gain = best([...others, boosted]) - without;
    return Math.max(0, gain) * (profile.attackWeight || 1);
}

/**
 * The attack a lasting effect adds to its unit until the end of the turn (Full Moon's +1,
 * Strengthen's +2), when that is all it does: every effect a fixed rise in attack. Otherwise
 * null. Read after the action has been updated for the target, which builds its effects.
 */
function turnAttackBoost(gameAction) {
    if (!gameAction || gameAction.name !== 'applyLastingEffect') {
        return null;
    }

    if (gameAction.duration !== 'untilEndOfTurn') {
        return null;
    }

    const effects = [].concat(gameAction.effect || []).map((e) => e && e.effect);
    if (effects.length === 0) {
        return null;
    }

    let total = 0;
    for (const effect of effects) {
        const value = effect && numericValue(effect);
        if (!effect || effect.type !== 'modifyAttack' || value === null || value <= 0) {
            return null;
        }

        total += value;
    }

    return total;
}

module.exports = { attackGain, turnAttackBoost };
