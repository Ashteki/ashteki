const { AbilityType } = require('../../constants');

// Units that leave play at the end of the round by themselves (the leavingUnits profile
// setting): Shade Prowler's Fade, Panther Spirit's Fleeting, a unit with Fade Away on it. Once
// exhausted such a unit has nothing left to do this round, so destroying it gains nothing: the
// bot spends no attack, damage or removal on it. While it is ready it can still attack or block,
// and counts in full.

const Forced = [AbilityType.ForcedInterrupt, AbilityType.ForcedReaction];
const LeavingActions = ['destroy', 'discard'];

/**
 * Whether the unit is to be destroyed or discarded at the end of this round, by its own ability
 * or that of an alteration on it, as the board is now (Snapseed stays with an alteration on it,
 * Prism Tetra with a status token).
 */
function leavesAtRoundEnd(card) {
    if (!card || typeof card.getReactions !== 'function') {
        return false;
    }

    return [card, ...(card.upgrades || [])].some((source) =>
        source.getReactions().some((ability) => removes(ability, card))
    );
}

function removes(ability, card) {
    const when = ability.when && ability.when.onRoundEnded;
    if (!when || !Forced.includes(ability.abilityType)) {
        return false;
    }

    try {
        const context = ability.createContext(ability.card.controller);
        const condition = ability.properties && ability.properties.condition;
        if (!when({}, context) || (condition && !condition(context))) {
            return false;
        }

        return (ability.gameAction || []).some((gameAction) => {
            if (!LeavingActions.includes(gameAction.name)) {
                return false;
            }

            gameAction.update(context);
            return [].concat(gameAction.target || []).includes(card);
        });
    } catch (error) {
        // an ability that needs the real event cannot be read: the unit counts in full
        return false;
    }
}

/**
 * Whether the unit has nothing left to do before it leaves play.
 */
function isSpent(card) {
    return !!card.exhausted && leavesAtRoundEnd(card);
}

function on(player) {
    return !!(player && player.profile && player.profile.leavingUnits);
}

module.exports = { leavesAtRoundEnd, isSpent, on };
