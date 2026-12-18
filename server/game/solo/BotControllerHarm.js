const { AbilityType, BattlefieldTypes } = require('../../constants');

// Units that cost the player who controls them (the controllerHarm profile setting): the board
// evaluation counts such a unit against its controller rather than for it, and the target
// policy judges it the other way round, so the bot leaves an opponent's Blood Puppet alone and
// is glad to be rid of its own. With playerTargets, the action scorer also reads which
// battlefield a summon is best put on (Summon Blood Puppet's player target).
//
// Two kinds are read from the cards:
// - a forced ability on the unit, or on an alteration attached to it, that damages its
//   controller's phoenixborn: Blood Puppet's wound at each round's end, Playtime's damage when
//   the unit attacks, blocks or guards. The evaluation counts that damage over the rounds the
//   profile sets (harmRounds).
// - a unit that cannot block and has no attack (Weeping Spirit): its life does nothing for its
//   controller, and it takes a place on the battlefield (idleUnit).

// the events that fire once a round
const RoundEvents = ['onRoundEnded'];
// the events that fire when the unit is used, counted as this share of a round: a unit that
// harms its controller when it is used is not used every round
const UseEvents = ['onAttackersDeclared', 'onDefendersDeclared'];
const UseShare = 0.5;

const Forced = [AbilityType.ForcedInterrupt, AbilityType.ForcedReaction];

/**
 * The damage a unit's forced abilities, and those of the alterations on it, are expected to deal
 * to its controller's phoenixborn each round.
 */
function harmPerRound(card) {
    const pb = card.controller && card.controller.phoenixborn;
    if (!pb || typeof card.getReactions !== 'function') {
        return 0;
    }

    let harm = 0;
    for (const source of [card, ...(card.upgrades || [])]) {
        for (const ability of source.getReactions()) {
            const share = eventShare(ability);
            if (!share || !Forced.includes(ability.abilityType)) {
                continue;
            }

            harm += share * damageTo(ability, pb);
        }
    }

    return harm;
}

function eventShare(ability) {
    const events = Object.keys(ability.when || {});
    if (events.some((name) => RoundEvents.includes(name))) {
        return 1;
    }

    return events.some((name) => UseEvents.includes(name)) ? UseShare : 0;
}

// the damage the ability's game actions deal to this phoenixborn, as damage or wound tokens
function damageTo(ability, pb) {
    let context;
    try {
        context = ability.createContext(ability.card.controller);
    } catch (error) {
        return 0;
    }

    let damage = 0;
    for (const gameAction of ability.gameAction || []) {
        const damages =
            gameAction.name === 'damage' ||
            (gameAction.name === 'addToken' && gameAction.type === 'damage');
        if (!damages) {
            continue;
        }

        try {
            gameAction.update(context);
        } catch (error) {
            continue;
        }

        const targets = [].concat(gameAction.target || []);
        if (targets.includes(pb)) {
            damage += typeof gameAction.amount === 'number' ? gameAction.amount : 1;
        }
    }

    return damage;
}

/**
 * A unit that cannot block and has no attack: it does nothing for its controller.
 */
function idle(card) {
    if ((card.attack || 0) > 0 || typeof card.checkRestrictions !== 'function') {
        return false;
    }

    // out of play (a conjuration in archives) its own effects do not apply yet
    return card.location === 'play area'
        ? !card.checkRestrictions('block')
        : printedCannotBlock(card);
}

// whether the card's own persistent effects stop it blocking (Weeping Spirit's Fearful)
function printedCannotBlock(card) {
    for (const ability of (card.abilities && card.abilities.persistentEffects) || []) {
        if (ability.whileAttached) {
            continue;
        }

        for (const factory of [].concat(ability.effect || [])) {
            let built;
            try {
                built = factory(card.game, card, {});
            } catch (error) {
                continue;
            }

            const effect = built && built.effect;
            const value = effect && effect.value;
            if (
                effect &&
                effect.type === 'abilityRestrictions' &&
                value &&
                value.type === 'block' &&
                !value.condition
            ) {
                return true;
            }
        }
    }

    return false;
}

/**
 * The parts of a unit's model this reads, for BoardModel.
 */
function unitFields(card) {
    return { harm: harmPerRound(card), idle: idle(card) };
}

/**
 * Whether a unit costs its controller more than it gives: one to harm is one to leave alone on
 * the opposing side and to be rid of on the bot's own.
 */
function isLiability(card) {
    return BattlefieldTypes.includes(card.type) && (harmPerRound(card) > 0 || idle(card));
}

function on(player) {
    return !!(player && player.profile && player.profile.controllerHarm);
}

module.exports = {
    harmPerRound,
    idle,
    printedCannotBlock,
    unitFields,
    isLiability,
    on,
    UseShare
};
