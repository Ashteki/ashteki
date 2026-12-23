const { Level, Magic } = require('../../constants');
const Dice = require('../dice');

const opposingUnit = (player) => !!player.opponent && player.opponent.unitsInPlay.length > 0;

/**
 * Ready spells whose focus ability pays off only if a power die of a magic was spent on their
 * cost, by stub: the magic, and whether the payoff has something to act on now. Mind Fog Owl
 * resolves the charm die's power (on an opposing unit); Nightsong Cricket's purge from a discard
 * pile is left out as worth less than a power die, and Meteor's extra damage to every unit,
 * the bot's own too, as it needs weighing.
 */
const Payoffs = {
    // Focus 1: 1 damage to a unit an opponent controls
    'summon-cerulean-diver': { magic: Magic.Sympathy, wanted: opposingUnit },
    // Focus 1: resolve the charm power die's ability (on an opposing unit)
    'summon-mind-fog-owl': { magic: Magic.Charm, wanted: opposingUnit }
};

/**
 * With the powerPayoffs profile setting: when the bot pays for a focused spell whose focus
 * ability needs a power die of its magic spent (Payoffs), it swaps one die of the chosen cost for
 * a ready power die of that magic, if the cost is still paid and the payoff has something to act
 * on. Otherwise the bot pays with the lowest dice that match (Dice.matchDice), and the focus
 * ability never happens.
 */
class BotPowerPayoff {
    /**
     * @param {Object} player - the bot
     * @param {Object[]} diceReq - the cost
     * @param {Object} context - the ability being paid for
     * @param {Object[]} chosen - the dice chosen so far, a full payment
     * @returns {Object[]} the dice to pay with
     */
    static choose(player, diceReq, context, chosen) {
        const card = context && context.source;
        const payoff = card && Payoffs[card.id];
        if (!(player.profile && player.profile.powerPayoffs) || !payoff || !(card.focus > 0)) {
            return chosen;
        }

        const isPower = (die) => die.level === Level.Power && die.magic === payoff.magic;
        if (chosen.some(isPower) || !payoff.wanted(player, context)) {
            return chosen;
        }

        const power = player.dice.find(
            (die) => !die.exhausted && isPower(die) && !chosen.includes(die)
        );
        if (!power) {
            return chosen;
        }

        // the die it stands in for: one of the same magic first, so the cost still matches
        const order = [...chosen].sort(
            (a, b) => (b.magic === payoff.magic ? 1 : 0) - (a.magic === payoff.magic ? 1 : 0)
        );
        for (const die of order) {
            const swapped = chosen.map((d) => (d === die ? power : d));
            if (Dice.canMatch(swapped, diceReq)) {
                return swapped;
            }
        }

        return chosen;
    }
}

BotPowerPayoff.Payoffs = Payoffs;

module.exports = BotPowerPayoff;
