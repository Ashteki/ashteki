const { Level } = require('../../constants');

// meditate from the top of the deck only while it holds at least this many cards, so the bot
// does not bring on fatigue
const DeckReserve = 8;
// the most dice one meditation changes
const MaxDice = 2;

/**
 * Plans a meditation that turns dice to the sides an action the bot wants needs. Each die is
 * turned to its power side, which pays for anything its class or basic side would.
 */
class BotMeditation {
    constructor(player) {
        this.player = player;
    }

    /**
     * @param {Object[]} wanted - actions the bot would take, best first; their other costs met
     * @returns {{action: Object, dice: Object[]}|null} the first action a meditation can pay
     *   for, and the dice to change
     */
    plan(wanted) {
        const player = this.player;
        if (!player.actions.side || player.deck.length < DeckReserve) {
            return null;
        }

        // basic dice first: they are the least use as they are
        const changeable = player.dice
            .filter((d) => !d.exhausted && d.level !== Level.Power)
            .sort((a, b) => (a.level === Level.Basic ? 0 : 1) - (b.level === Level.Basic ? 0 : 1));

        for (const action of wanted) {
            const dice = this.diceFor(action, changeable);
            if (dice) {
                return { action, dice };
            }
        }

        return null;
    }

    diceFor(action, changeable) {
        for (const die of changeable) {
            if (this.payableWith(action, [die])) {
                return [die];
            }
        }

        if (MaxDice < 2) {
            return null;
        }

        for (let i = 0; i < changeable.length; i++) {
            for (let j = i + 1; j < changeable.length; j++) {
                const dice = [changeable[i], changeable[j]];
                if (this.payableWith(action, dice)) {
                    return dice;
                }
            }
        }

        return null;
    }

    /**
     * Whether the action could be taken with these dice on their power side, once the
     * meditation has spent the side action.
     */
    payableWith(action, dice) {
        const player = this.player;
        const levels = dice.map((d) => d.level);
        dice.forEach((d) => (d.level = Level.Power));
        player.actions.side -= 1;
        try {
            return action.meetsRequirements(action.createContext(player)) === '';
        } finally {
            player.actions.side += 1;
            dice.forEach((d, i) => (d.level = levels[i]));
        }
    }
}

module.exports = BotMeditation;
