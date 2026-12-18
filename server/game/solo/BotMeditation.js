const { Level } = require('../../constants');
const Dice = require('../dice');
const Die = require('../Die');

// meditate from the top of the deck only while it holds at least this many cards, so the bot
// does not bring on fatigue
const DeckReserve = 8;
// the most dice one meditation changes
const MaxDice = 2;

/**
 * Plans a meditation that turns dice to the sides an action the bot wants needs. Each die is
 * turned to its power side, which pays for anything its class or basic side would.
 *
 * Each die changed takes a card: the top of the deck while it holds DeckReserve cards; with the
 * meditateFromHand profile setting, after that a card from hand the bot does not want to play
 * (the least wanted first, never the card the meditation pays for), as players do late in a
 * game rather than pass with dice they cannot use.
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
        if (!player.actions.side) {
            return null;
        }

        // basic dice first: they are the least use as they are
        const changeable = player.dice
            .filter((d) => !d.exhausted && d.level !== Level.Power)
            .sort((a, b) => (a.level === Level.Basic ? 0 : 1) - (b.level === Level.Basic ? 0 : 1));

        for (const action of wanted) {
            const dice = this.diceFor(action, changeable);
            const cards = dice && this.cardsFor(dice.length, wanted, [action.card]);
            if (cards) {
                return { action, dice, cards };
            }
        }

        return null;
    }

    /**
     * The cards to meditate for this many dice: 'top' for the top of the deck, or a card from
     * hand (see the class comment); null if there are not enough.
     * @param {number} count
     * @param {Object[]} wanted - the actions the bot wants, with their weights
     * @param {Object[]} keep - cards not to meditate
     */
    cardsFor(count, wanted, keep = []) {
        const player = this.player;
        const cards = [];
        for (let i = 0; i < count && player.deck.length - i >= DeckReserve; i++) {
            cards.push('top');
        }

        if (cards.length < count && player.profile && player.profile.meditateFromHand) {
            const worth = (card) =>
                Math.max(0, ...wanted.filter((a) => a.card === card).map((a) => a.weight || 0));
            const spare = player.hand
                .filter((card) => !keep.includes(card))
                .sort((a, b) => worth(a) - worth(b));
            cards.push(...spare.slice(0, count - cards.length));
        }

        return cards.length === count ? cards : null;
    }

    /**
     * A meditation that lets the bot's dice pay for more of what it wants this round, counted
     * together (profile setting meditateForRound): players meditate at the start of a turn to set
     * up the round's dice, often when they can already pay for their next play.
     * @param {Object[]} wanted - actions the bot would take this round, best first, with their
     *   weights, whether or not its dice can pay for them now
     * @param {number} margin - what the meditation must add to the actions paid for, as the side
     *   action and the card meditated are worth something
     * @returns {{dice: Object[], gain: number}|null}
     */
    planForRound(wanted, margin) {
        const player = this.player;
        if (!player.actions.side) {
            return null;
        }

        const changeable = player.dice.filter((d) => !d.exhausted && d.level !== Level.Power);
        const costs = wanted
            .filter((action) => !(action.card instanceof Die))
            .map((action) => ({ weight: action.weight, diceReq: diceReq(action, player) }))
            .filter((c) => c.diceReq.length > 0);
        if (costs.length === 0 || changeable.length === 0) {
            return null;
        }

        const now = this.roundValue(costs);
        let best = null;
        const consider = (dice) => {
            const gain = this.withPowerSides(dice, () => this.roundValue(costs)) - now;
            if (gain > margin && (!best || gain > best.gain)) {
                best = { dice, gain };
            }
        };

        for (let i = 0; i < changeable.length; i++) {
            consider([changeable[i]]);
            for (let j = i + 1; j < changeable.length && MaxDice >= 2; j++) {
                consider([changeable[i], changeable[j]]);
            }
        }

        // the fewest dice that make the gain: a second die only when it adds to it. From hand,
        // only cards the round's plan does not use
        const cards =
            best &&
            this.cardsFor(
                best.dice.length,
                wanted,
                wanted.map((a) => a.card)
            );
        return cards ? { ...best, cards } : null;
    }

    /**
     * What the actions the ready dice can pay for, taken best first, are worth together.
     */
    roundValue(costs) {
        let pool = this.player.dice.filter((d) => !d.exhausted);
        let value = 0;
        for (const { weight, diceReq } of costs) {
            const matched = Dice.matchDice(pool, diceReq, true);
            if (matched.length === Dice.getRequiredCount(diceReq)) {
                pool = pool.filter((d) => !matched.includes(d));
                value += weight;
            }
        }

        return value;
    }

    withPowerSides(dice, fn) {
        const levels = dice.map((d) => d.level);
        dice.forEach((d) => (d.level = Level.Power));
        try {
            return fn();
        } finally {
            dice.forEach((d, i) => (d.level = levels[i]));
        }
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

// the dice an action's costs ask for
function diceReq(action, player) {
    const context = action.createContext(player);
    return (action.cost || [])
        .filter((cost) => typeof cost.getDiceReq === 'function')
        .flatMap((cost) => cost.getDiceReq(context));
}

module.exports = BotMeditation;
