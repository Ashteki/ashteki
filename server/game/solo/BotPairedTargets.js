/**
 * Pairs of targets that share one effect (Fork Lightning: choose two units, 1 damage to each).
 * The first target has no game action of its own, and the second, which depends on it, holds an
 * area effect over both. Read one at a time, the first target seems to do nothing, so the bot
 * left it empty and the spell did nothing.
 */

/**
 * The second target of the pair this target begins, or null if it begins none.
 * @param {Object} target - an AbilityTargetCard
 */
function secondOf(target) {
    const second = target.dependentTarget;
    const own = [].concat(target.properties.gameAction || []);
    return own.length === 0 && second && second.selector && areaOf(second) ? second : null;
}

/**
 * Whether this target is the second of a pair.
 */
function isSecond(target) {
    return !!target.dependsOnTarget && secondOf(target.dependsOnTarget) === target;
}

/**
 * The game action a card gets as this target of a pair, or null if the target is not one of a
 * pair or the pair's effect leaves the card out.
 * @param {Object} target - either target of the pair
 * @param {Object} context - with the card set as this target (BotChoicePolicy.contextFor)
 * @param {Object} card
 */
function actionOn(target, context, card) {
    const second = isSecond(target) ? target : secondOf(target);
    if (!second) {
        return null;
    }

    const area = areaOf(second);
    area.update(context);
    if (!area.target.includes(card) || !area.gameAction) {
        return null;
    }

    area.gameAction.update(context);
    return area.gameAction;
}

// the area effect a target holds, on its own or in a conditional ("if you do")
function areaOf(target) {
    return []
        .concat(target.properties.gameAction || [])
        .flatMap((action) => [action, ...[].concat(action.trueGameAction || [])])
        .find((action) => action.name === 'OrderedAoE');
}

module.exports = { secondOf, isSecond, actionOn };
