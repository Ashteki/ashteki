const { Level } = require('../../constants');
const { damageMultiplier, preventsAllDamage } = require('./BotCombat');
const { modelUnitValue } = require('./BotEvaluation');

// Re-rolling the opponent's dice (Victoria Glassfire's Surprise!, with the opponentRerolls
// profile setting) and the status tokens that gives a spell that collects them (Keepsake, with
// tokenSpells): the dice worth choosing, and what they are worth. The action scorer and the dice
// prompt both ask here, so the bot re-rolls the dice it scored.

// what one level of a die (basic, class, power) is worth, on the board evaluation's scale, where
// a ready die is worth 0.4
const LevelValue = 0.3;
const LevelRank = { [Level.Basic]: 0, [Level.Class]: 1, [Level.Power]: 2 };
// a die has 1 power side, 3 class and 2 basic
const ExpectedRank = (1 * 2 + 3 * 1) / 6;

// the spells that collect a status token for each opposing die affected, and the most they hold
const TokenSpells = { keepsake: 4 };
// the share of a token spell's damage counted as its tokens are gained: spending them takes a
// main action, a die and the spell
const TokenShare = 0.5;

const isOn = (player, setting) => !!(player.profile && player.profile[setting]);
const isTokenSpell = (card) => TokenSpells[card.id] !== undefined;

// how much better (or worse, below 0) a re-roll is expected to leave the die
function rerollGain(die) {
    return (ExpectedRank - LevelRank[die.level]) * LevelValue;
}

function byLevel(dice) {
    return [...dice].sort((a, b) => LevelRank[a.level] - LevelRank[b.level]);
}

/**
 * The bot's own dice a re-roll must take: the lowest levels, which lose least by it.
 */
function ownDice(dice, count) {
    return byLevel(dice.filter((die) => !die.exhausted)).slice(0, count);
}

/**
 * What a token spell's damage would do now: the most any opposing unit it can target would lose
 * by it, and at least a point for each damage, as a better target may come.
 * @param {number} damage
 * @param {Object} model - the scorer's board model (BotEvaluation BoardModel)
 */
function damageWorth(damage, model) {
    if (damage <= 0) {
        return 0;
    }

    const losses = model.opponent.units
        .filter(
            (unit) =>
                !unit.card ||
                (!unit.card.anyEffect('cannotBeSpellTarget') && !preventsAllDamage(unit.card))
        )
        .map((unit) => {
            const dealt =
                Math.max(0, damage - (unit.armor || 0)) *
                (unit.card ? damageMultiplier(unit.card) : 1);
            return modelUnitValue(unit) - modelUnitValue({ ...unit, damage: unit.damage + dealt });
        });
    return Math.max(damage, ...losses);
}

/**
 * With tokenSpells: what affecting this many of the opponent's dice adds to the token spells on
 * the bot's spellboard, none past the most tokens each holds.
 */
function tokenGain(player, diceCount, model) {
    if (!isOn(player, 'tokenSpells')) {
        return 0;
    }

    return player.spellboard.filter(isTokenSpell).reduce((sum, card) => {
        const tokens = Math.min(TokenSpells[card.id], card.status + diceCount);
        return sum + TokenShare * (damageWorth(tokens, model) - damageWorth(card.status, model));
    }, 0);
}

/**
 * With tokenSpells: the tokens a re-roll now would lose, as a token spell the bot could set out
 * is still in its hand. The bot sets the spell out first.
 */
function tokensForgone(player, diceCount, model) {
    if (!isOn(player, 'tokenSpells') || player.spellboard.some(isTokenSpell)) {
        return 0;
    }

    const spell = player.hand.find((c) => isTokenSpell(c) && player.canPlayToSpellboard(c));
    return spell ? TokenShare * damageWorth(Math.min(TokenSpells[spell.id], diceCount), model) : 0;
}

/**
 * The opponent's dice to re-roll, power dice first, then class: as many as leave the bot best
 * off, as it must then re-roll as many of its own (basic dice first).
 * @param {Object} player - the bot
 * @param {Object[]} legal - the opposing dice it may choose
 * @param {Object[]} own - the bot's dice that will be left once the ability is paid for
 * @param {number} limit - the most dice it may choose
 * @param {Object} model - the board model
 * @returns {{dice: Object[], value: number, ownValue: number}} the dice; what their re-roll and
 *   its tokens are worth; and what the bot's own re-roll after it is worth
 */
function choose(player, legal, own, limit, model) {
    const theirs = byLevel(legal).reverse();
    const mine = ownDice(own, limit);
    // the engine asks for exactly as many of the bot's dice, so never more than it has; with none
    // left it re-rolls none
    const most = Math.min(limit, theirs.length, mine.length > 0 ? mine.length : limit);
    let best = { dice: [], value: 0, ownValue: 0 };
    for (let n = 1; n <= most; n++) {
        const spoiled = theirs.slice(0, n).reduce((sum, die) => sum - rerollGain(die), 0);
        const value = spoiled + tokenGain(player, n, model);
        const ownValue = mine.slice(0, n).reduce((sum, die) => sum + rerollGain(die), 0);
        if (value + ownValue > best.value + best.ownValue + 1e-9) {
            best = { dice: theirs.slice(0, n), value, ownValue };
        }
    }

    return best;
}

// the most of the opponent's dice an ability re-rolls at once, 0 when it re-rolls none
function rerollLimit(ability) {
    return (ability.targets || [])
        .filter(
            ({ properties }) =>
                properties.owner === 'opponent' &&
                [].concat(properties.gameAction || []).some((a) => a.name === 'rerollDice')
        )
        .reduce((most, { properties }) => {
            const count = properties.numDice;
            return Math.max(most, typeof count === 'number' ? count : 1);
        }, 0);
}

/**
 * With tokenSpells: what setting a token spell out adds for the tokens it should gain from the
 * re-rolls the bot has in play: this round's, from an ability still ready and the dice each
 * player has left, or half as much for next round's. Nothing without such an ability.
 */
function tokenSpellValue(player, card, model) {
    if (!isOn(player, 'tokenSpells') || !isTokenSpell(card)) {
        return 0;
    }

    const ready = (dice) => dice.filter((die) => !die.exhausted).length;
    const most = TokenSpells[card.id];
    let best = 0;
    for (const source of [player.phoenixborn, ...player.spellboard]) {
        for (const ability of source ? source.abilities.actions : []) {
            const limit = Math.min(most, rerollLimit(ability));
            const now = source.exhausted
                ? 0
                : Math.min(limit, ready(player.opponent.dice), Math.max(0, ready(player.dice) - 1));
            best = Math.max(best, damageWorth(now, model), damageWorth(limit, model) / 2);
        }
    }

    return TokenShare * best;
}

module.exports = { choose, ownDice, tokenSpellValue, tokensForgone };
