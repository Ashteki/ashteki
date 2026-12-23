const { Level } = require('../../constants');
const Dice = require('../dice');
const Die = require('../Die');

// the most sets of dice tried for one cost
const MaxCandidates = 300;

/**
 * Chooses the dice to pay a cost with so that the dice left pay for as much as possible of the
 * rest of the round's plan (profile setting planCostDice): a basic cost, or a class cost with a
 * power die to spare, takes the die the other actions the bot wants need least, not just the
 * first that matches (Dice.matchDice).
 */
class BotCostDice {
    /**
     * The round's plan: the actions the bot wants this round, best first, whether or not its
     * dice can pay for them now, with their weights and dice costs.
     * @param {Object[]} wanted - from BotTurnPolicy.wantedActions
     * @param {Object} player
     */
    static plan(wanted, player) {
        return wanted
            .filter((action) => !(action.card instanceof Die))
            .map((action) => ({
                card: action.card,
                weight: action.weight,
                diceReq: diceReq(action, player)
            }))
            .filter((c) => c.diceReq.length > 0);
    }

    /**
     * @param {Object[]} pool - the dice the cost may be paid from
     * @param {Object[]} req - the cost's dice requirements
     * @param {Object[]} plan - from plan(), the action being paid for left out
     * @param {Object[]} fallback - the dice chosen otherwise, kept on a tie
     * @param {Object[]} [reserved] - dice to keep back when the cost can be paid without them
     * @returns {Object[]} the dice to spend
     */
    static choose(pool, req, plan, fallback, reserved = []) {
        const ready = pool.filter((d) => !d.exhausted);
        const score = (dice) => ({
            reserved: dice.filter((d) => reserved.includes(d)).length,
            value: roundValue(
                ready.filter((d) => !dice.includes(d)),
                plan
            ),
            kept: keptValue(ready.filter((d) => !dice.includes(d)))
        });
        const better = (a, b) =>
            a.reserved !== b.reserved
                ? a.reserved < b.reserved
                : a.value !== b.value
                  ? a.value > b.value
                  : a.kept > b.kept;

        let best = { dice: fallback, score: score(fallback) };
        for (const dice of candidates(ready, req)) {
            const s = score(dice);
            if (better(s, best.score)) {
                best = { dice, score: s };
            }
        }

        return best.dice;
    }
}

/**
 * What the plan's actions the dice can pay for, taken best first, are worth together (as
 * BotMeditation.roundValue).
 */
function roundValue(dice, plan) {
    let pool = dice;
    let value = 0;
    for (const { weight, diceReq } of plan) {
        const matched = Dice.matchDice(pool, diceReq, true);
        if (matched.length === Dice.getRequiredCount(diceReq)) {
            pool = pool.filter((d) => !matched.includes(d));
            value += weight;
        }
    }

    return value;
}

// on a tie, keep the dice that pay for more: power over class over basic
function keptValue(dice) {
    return dice.reduce((sum, d) => sum + ({ basic: 0, class: 1, power: 2 }[d.level] || 0), 0);
}

/**
 * The sets of dice that pay the requirements, one for each way of choosing dice by magic and
 * level (dice alike are interchangeable), up to MaxCandidates.
 */
function candidates(dice, req) {
    const slots = [];
    const directs = req.filter((r) => !Array.isArray(r));
    // the most demanding first, so they are not left without a die
    const rank = (r) => ({ power: 0, class: 1, basic: 2 })[r.level] || 0;
    directs
        .filter((r) => r.level !== Level.Basic)
        .sort((a, b) => rank(a) - rank(b))
        .forEach((r) => {
            for (let i = 0; i < r.count; i++) slots.push([r]);
        });
    req.filter((r) => Array.isArray(r)).forEach((options) => {
        for (let i = 0; i < options[0].count; i++) {
            slots.push(options.map((o) => ({ ...o, count: 1 })));
        }
    });
    directs
        .filter((r) => r.level === Level.Basic)
        .forEach((r) => {
            for (let i = 0; i < r.count; i++) slots.push([r]);
        });

    const results = [];
    const seen = new Set();
    const search = (i, available, chosen) => {
        if (results.length >= MaxCandidates) {
            return;
        }

        if (i === slots.length) {
            const key = chosen.map(typeKey).sort().join(',');
            if (!seen.has(key)) {
                seen.add(key);
                results.push(chosen);
            }

            return;
        }

        const tried = new Set();
        for (const option of slots[i]) {
            for (const die of available) {
                const key = typeKey(die);
                if (tried.has(key) || !Dice.findDie([die], option)) {
                    continue;
                }

                tried.add(key);
                search(
                    i + 1,
                    available.filter((d) => d !== die),
                    [...chosen, die]
                );
            }
        }
    };

    search(0, dice, []);
    return results;
}

function typeKey(die) {
    return `${die.magic}:${die.level}`;
}

// the dice an action's costs ask for
function diceReq(action, player) {
    const context = action.createContext(player);
    return (action.cost || [])
        .filter((cost) => typeof cost.getDiceReq === 'function')
        .flatMap((cost) => cost.getDiceReq(context));
}

module.exports = BotCostDice;
