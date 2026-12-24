const { BattlefieldTypes, UpgradeCardTypes } = require('../../constants');

// What a unit gains or loses when an alteration comes off it: Ice Buff's life, Regress's lost
// attack given back. The choice policy ranks alterations to discard by it, and the action
// scorer applies it to its board model (with the payoffCosts profile setting).

// the game actions that take an alteration off its unit for good
const DiscardingActions = ['destroy', 'discard', 'moveToBottom', 'purge', 'returnToDeck'];

const ExhaustedShare = 0.75;

/**
 * Whether the card is an alteration in play, on a unit or a phoenixborn.
 */
function isAttached(card) {
    return (
        UpgradeCardTypes.includes(card.type) &&
        !!card.parent &&
        (card.parent.upgrades || []).includes(card)
    );
}

function numericValue(effect) {
    const value = effect.value && effect.value.value !== undefined ? effect.value.value : null;
    return typeof value === 'number' ? value : null;
}

/**
 * The unit's own effects that stop when the alteration leaves it: Ice Golem's +2 life while it
 * has an alteration.
 */
function endedEffects(upgrade) {
    const unit = upgrade.parent;
    const conditional = unit.persistentEffects.filter(
        (ability) => typeof ability.condition === 'function' && !ability.match
    );
    if (conditional.length === 0) {
        return [];
    }

    const holds = (ability) => {
        try {
            return !!ability.condition(unit.game.getFrameworkContext(unit.controller));
        } catch (error) {
            // a condition that needs more than this context: taken as not changing
            return null;
        }
    };
    const active = conditional.filter((ability) => holds(ability) === true);
    const upgrades = unit.upgrades;
    let ended;
    try {
        unit.upgrades = upgrades.filter((u) => u !== upgrade);
        ended = active.filter((ability) => holds(ability) === false);
    } finally {
        unit.upgrades = upgrades;
    }

    const effects = [];
    for (const ability of ended) {
        for (const factory of [].concat(ability.effect || [])) {
            try {
                const built = factory(unit.game, unit, {});
                if (built && built.effect) {
                    effects.push(built.effect);
                }
            } catch (error) {
                // an effect that needs more than the card to be built is left out
            }
        }
    }

    return effects;
}

// how much a stat changes when modifiers adding up to `removed` come off: a stat stops at 0, so
// Regress's -3 on a 2 attack unit gives back 2, not 3
function statChange(unit, stat, removed) {
    if (removed === 0 || unit.anyEffect(`set${stat}`)) {
        return 0;
    }

    const now = stat === 'Attack' ? unit.attack : unit.life;
    const total = unit.sumEffects(`modify${stat}`);
    const printed = stat === 'Attack' ? unit.printedAttack : unit.printedLife;
    const raw = now === 0 && typeof printed === 'number' ? Math.min(0, printed + total) : now;
    return Math.max(0, raw - removed) - now;
}

/**
 * How the unit changes when the alteration leaves it.
 * @param {Object} upgrade - an alteration on a unit
 * @returns {{attack: number, life: number, readies: boolean, others: Object[]}} the changes to
 *   its attack and life, whether it is no longer exhausted, and the other effects it loses
 */
function changeWithout(upgrade) {
    const unit = upgrade.parent;
    const own = unit.effects.filter((e) => e.context && e.context.source === upgrade);
    let attack = 0;
    let life = 0;
    const others = [];
    for (const effect of [...own, ...endedEffects(upgrade)]) {
        const value = numericValue(effect);
        if (effect.type === 'modifyAttack' && value !== null) {
            attack += value;
        } else if (effect.type === 'modifyLife' && value !== null) {
            life += value;
        } else if (effect.type !== 'exhausted') {
            others.push(effect);
        }
    }

    return {
        attack: statChange(unit, 'Attack', attack),
        life: statChange(unit, 'Life', life),
        readies:
            own.some((e) => e.type === 'exhausted') &&
            !unit.hasToken('exhaustion') &&
            !unit.hasToken('gravityFlux') &&
            !unit.effects.some((e) => e.type === 'exhausted' && !own.includes(e)),
        others
    };
}

/**
 * What the unit is worth without the alteration, less what it is worth with it: negative for an
 * alteration that helps the unit, and more so when it would be destroyed without it.
 * @param {Function} weigh - what an effect with no number counts for (positive) or against the
 *   unit (BotChoicePolicy.attachedEffectWeight)
 */
function valueWithout(upgrade, weigh) {
    const unit = upgrade.parent;
    const value = (attack, life, exhausted) =>
        life <= 0 ? 0 : (attack + life) * (exhausted ? ExhaustedShare : 1);
    const change = changeWithout(upgrade);
    const left = unit.life - (unit.damage || 0);
    const other = change.others.reduce((sum, effect) => sum + weigh(effect), 0);
    return (
        value(unit.attack + change.attack, left + change.life, unit.exhausted && !change.readies) -
        value(unit.attack, left, unit.exhausted) -
        other
    );
}

function onUnit(upgrade) {
    return BattlefieldTypes.includes(upgrade.parent.type);
}

module.exports = { DiscardingActions, changeWithout, isAttached, onUnit, valueWithout };
