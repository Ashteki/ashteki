// Rough combat estimates for bot decisions. They use attack, life, wounds and armor only, and
// ignore other card abilities (damage prevention, triggered effects), so they are a guide, not a
// forecast.

function remainingLife(card) {
    return Math.max(0, card.life - card.damage);
}

/**
 * What a card is worth on the battlefield, for comparing trades.
 */
function unitValue(card) {
    return card.attack + remainingLife(card);
}

/**
 * The likely result of one fight.
 * @param {Object} attacker
 * @param {Object} defender - the unit attacked, blocking or guarding
 * @param {boolean} strikesBack - whether the defender deals damage back (blockers and guards
 *   always do; an attacked unit does unless it is exhausted)
 * @returns {{attackerDies: boolean, defenderDies: boolean}}
 */
function fight(attacker, defender, strikesBack = true) {
    return {
        attackerDies: strikesBack && damageDealt(defender, attacker) >= remainingLife(attacker),
        defenderDies: damageDealt(attacker, defender) >= remainingLife(defender)
    };
}

// a unit's armor prevents that much of each blow
function damageDealt(source, card) {
    return Math.max(0, source.attack - (card.armor || 0));
}

/**
 * How the fight between `attacker` and `defender` comes out for the defending side: positive is
 * good for it, negative costs it more than it gains (not counting any damage a blocker stops).
 * @param {boolean} strikesBack - see fight
 */
function blockScore(attacker, defender, strikesBack = true) {
    const result = fight(attacker, defender, strikesBack);
    if (!result.defenderDies) {
        // stops the damage and survives, and may kill the attacker
        return 10 + (result.attackerDies ? unitValue(attacker) : 0);
    }

    if (result.attackerDies) {
        // a trade
        return unitValue(attacker) - unitValue(defender);
    }

    // a chump block: loses the unit to stop the damage
    return -unitValue(defender);
}

module.exports = { remainingLife, unitValue, fight, blockScore };
