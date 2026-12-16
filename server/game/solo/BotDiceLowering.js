const Dice = require('../dice');
const BotReactionThreat = require('./BotReactionThreat');

// what a reaction the opponent plays costs the bot, on average, in board evaluation points
// (BotEvaluation): about a small unit, or a few points of phoenixborn life
const ReactionHarm = 4;

/**
 * Which of the opponent's dice to lower (the illusion dice power, or a card that lowers
 * opposing dice): those that switch off the most expected harm from the reactions it could play
 * (BotReactionThreat). A lowered die stays lowered until the dice are rolled again, so a reaction
 * switched off stays off for the rest of the round, unless the opponent has another die to pay
 * with.
 */
class BotDiceLowering {
    /**
     * @param {Object} player - the bot
     */
    constructor(player, threatModel = new BotReactionThreat(player)) {
        this.player = player;
        this.threatModel = threatModel;
    }

    /**
     * @param {Object[]} candidates - the opposing dice that can be lowered
     * @param {number} count - the most dice that can be lowered
     * @returns {{dice: Object[], value: number}} the dice to lower and the expected harm that
     *   switches off; no dice when nothing is switched off
     */
    plan(candidates, count) {
        const opponent = this.player.opponent;
        if (!opponent || candidates.length === 0 || count <= 0) {
            return { dice: [], value: 0 };
        }

        const threats = this.threatModel.allThreats();
        const before = harm(threats, opponent.dice);
        if (before === 0) {
            return { dice: [], value: 0 };
        }

        let best = { dice: [], value: 0 };
        for (const dice of subsets(candidates, count)) {
            const pool = opponent.dice.map((die) => (dice.includes(die) ? lowered(die) : die));
            const value = before - harm(threats, pool);
            // the fewest dice for the same value, so the rest can be spent on main plays
            if (value > best.value + 1e-9) {
                best = { dice, value };
            }
        }

        return best;
    }

    /**
     * The dice to lower when the prompt lets the bot lower up to `count`: the plan's dice, then
     * as many others as it may, power dice first, since lowering costs nothing more and takes
     * away the opponent's dice powers and power costs.
     */
    choose(candidates, count) {
        const chosen = [...this.plan(candidates, count).dice];
        const rest = candidates
            .filter((die) => !chosen.includes(die))
            .sort((a, b) => levelRank(b) - levelRank(a));
        for (const die of rest) {
            if (chosen.length >= count) {
                break;
            }

            chosen.push(die);
        }

        return chosen;
    }
}

function harm(threats, pool) {
    return threats
        .filter((threat) => Dice.canMatch(pool, threat.diceReq))
        .reduce((sum, threat) => sum + threat.chance * ReactionHarm, 0);
}

// the die as a plain object, one level lower
function lowered(die) {
    return { magic: die.magic, level: Dice.levelDown(die), exhausted: die.exhausted };
}

function levelRank(die) {
    return { basic: 0, class: 1, power: 2 }[die.level] || 0;
}

// every set of 1 to `count` dice from the list, smaller sets first
function subsets(dice, count) {
    const result = [];
    const extend = (start, chosen) => {
        if (chosen.length > 0) {
            result.push(chosen);
        }

        if (chosen.length === count) {
            return;
        }

        for (let i = start; i < dice.length; i++) {
            extend(i + 1, [...chosen, dice[i]]);
        }
    };
    extend(0, []);
    return result.sort((a, b) => a.length - b.length);
}

module.exports = BotDiceLowering;
module.exports.ReactionHarm = ReactionHarm;
