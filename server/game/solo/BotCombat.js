const { Magic } = require('../../constants');

// Rough combat estimates for bot decisions. They use attack, life, wounds, armor, an attached
// astral die and effects that prevent all damage only, and ignore other card abilities (other
// damage prevention, triggered effects), so
// they are a guide, not a forecast. A unit's value can count how many abilities it has
// (abilityCount), but not what they do.

function remainingLife(card) {
    return Math.max(0, card.life - card.damage);
}

/**
 * How many abilities a unit has that it can still use in play: its actions, reactions and
 * interrupts, persistent effects and keywords, counting those it has gained and none while it
 * is blank. Drawbacks such as Fearful count too: this is a rough sign of what the card does
 * beyond its attack and life.
 *
 * Each keyword the unit has (overkill, terrifying, ...) counts once, however it got it, and a
 * persistent effect of its own that only adds keywords is not counted as well. Drowning, a
 * drawback, is not counted. Left out: the abilities every unit is given to carry out keywords,
 * armor and damage prevention (they do nothing until it has the keyword, armor is in the fight
 * estimates, and an effect that prevents damage counts as the unit's own); abilities that
 * trigger as the card enters play (entersPlay, such as Light Bringer's), which are spent by
 * then; and abilities that only work from somewhere else, such as Swift Messenger's reaction
 * from hand.
 */
function abilityCount(card) {
    if (typeof card.getReactions !== 'function') {
        return 0;
    }

    const abilities = card.abilities || {};
    const keywordAbilities = abilities.keywordReactions || [];
    const keywordEffects = abilities.keywordPersistentEffects || [];
    const inPlay = (ability) => {
        const location = [].concat(ability.location || 'play area');
        return location.includes('play area') || location.includes('any');
    };
    // the effects it has applied, while the card is in play
    const onlyAddsKeywords = (effect) =>
        (effect.ref || []).length > 0 &&
        effect.ref.every((applied) => applied.effect && applied.effect.type === 'addKeyword');
    // a keyword ability is also listed among the printed reactions
    const reactions = card
        .getReactions()
        .filter(
            (r) =>
                !keywordAbilities.includes(r) &&
                !(r.properties && r.properties.entersPlay) &&
                inPlay(r)
        );
    const effects = card.persistentEffects.filter(
        (e) => !keywordEffects.includes(e) && !onlyAddsKeywords(e) && inPlay(e)
    );
    return card.actions.filter(inPlay).length + reactions.length + effects.length + keywords(card);
}

// how many keywords a card has now, drawbacks aside
function keywords(card) {
    const names = new Set(
        (card.getEffects ? card.getEffects('addKeyword') : []).flatMap((k) => Object.keys(k))
    );
    names.delete('drowning');
    return [...names].filter((name) => card.getKeywordValue(name) > 0).length;
}

/**
 * What a card is worth on the battlefield, for comparing trades.
 * @param {number} [abilityWeight] - what each of its abilities adds (profile unitAbilityValue)
 */
function unitValue(card, abilityWeight = 0) {
    return (
        card.attack + remainingLife(card) + (abilityWeight ? abilityWeight * abilityCount(card) : 0)
    );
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
    const defenderDies = damageDealt(attacker, defender) >= remainingLife(defender);
    // with Quick Strike, an attacker deals its damage first: a defender it destroys deals none
    const struckFirst = defenderDies && attacksFirst(attacker);
    return {
        attackerDies:
            strikesBack &&
            !struckFirst &&
            damageDealt(defender, attacker) >= remainingLife(attacker),
        defenderDies
    };
}

// whether an attacking unit deals its damage before the units in battle with it (Quick Strike);
// a plain object standing for a unit can say so with quickStrike
function attacksFirst(card) {
    return typeof card.attacksFirst === 'function' ? card.attacksFirst() : !!card.quickStrike;
}

// a unit's armor prevents that much of each blow, and an astral die on it the first point of
// the first blow (one fight is one blow); a unit that prevents all damage takes none. What is left
// is multiplied for a unit that takes more (Hunter's Mark)
function damageDealt(source, card) {
    if (preventsAllDamage(card)) {
        return 0;
    }

    return (
        Math.max(0, source.attack - (card.armor || 0) - preventsOnce(card)) * damageMultiplier(card)
    );
}

/**
 * How many wounds each damage the card receives places on it: 2 with Hunter's Mark on it, as
 * DealDamageAction works it out. Wounds placed as tokens are not multiplied. A plain object
 * standing for a unit can say so with damageMultiplier.
 */
function damageMultiplier(card) {
    if (Array.isArray(card.effects) && typeof card.sumEffects === 'function') {
        return card.sumEffects('multiplyDamage') || 1;
    }

    return card.damageMultiplier || 1;
}

/**
 * Whether an effect on the card prevents all damage dealt to it: Turtle Guard's Withdraw while it
 * is exhausted, Glaciate, Safeguard. Safeguard's only prevents the opponent's damage, but the
 * bot asks this of damage from the other side (a fight, its own attack or spell), so a condition
 * on whose damage it is is taken to hold. A plain object standing for a unit can say so with
 * preventsAllDamage.
 */
function preventsAllDamage(card) {
    if (Array.isArray(card.effects) && typeof card.anyEffect === 'function') {
        return card.effects.some((effect) => effect.type === 'preventAllDamage');
    }

    return !!card.preventsAllDamage;
}

// the damage an astral die attached to the card prevents, once, before it leaves the card
function preventsOnce(card) {
    return (card.dieUpgrades || []).some((die) => die.magic === Magic.Astral) ? 1 : 0;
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

module.exports = {
    attacksFirst,
    abilityCount,
    remainingLife,
    unitValue,
    fight,
    blockScore,
    damageDealt,
    damageMultiplier,
    preventsAllDamage,
    preventsOnce
};
