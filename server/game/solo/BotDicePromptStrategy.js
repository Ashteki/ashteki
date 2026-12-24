const { Level } = require('../../constants');
const BotDiceLowering = require('./BotDiceLowering');
const { BoardModel } = require('./BotEvaluation');
const BotReroll = require('./BotReroll');

class BotDicePromptStrategy {
    constructor(player) {
        this.player = player;
        this.lowering = new BotDiceLowering(player);
    }

    execute(prompt) {
        let selectPool = [];
        // select dice depending on what it's for
        const numDice = diceCount(prompt);
        if (prompt.properties.owner === 'self' && lowersDice(prompt) && forced(prompt)) {
            // a die it must lower (Star Prison on its unit: a class die each turn, or the
            // prison is discarded only when it has none): any legal die, class before power
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            selectPool = ownDiceToLower(legal, numDice, true);
        } else if (
            prompt.properties.owner === 'self' &&
            lowersDice(prompt) &&
            lowerOwnDice(this.player)
        ) {
            // with lowerOwnDice: the dice the action scorer counted (Absorption lowers one for
            // each damage it prevents), never more than the damage pending
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            selectPool = ownDiceToLower(legal, Math.min(numDice, pendingDamage(prompt.context)));
        } else if (
            prompt.properties.owner === 'self' &&
            rerollsDice(prompt) &&
            forced(prompt) &&
            opponentRerolls(this.player)
        ) {
            // its own dice it must re-roll (after Surprise!), the lowest levels first
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            selectPool = BotReroll.ownDice(legal, numDice);
        } else if (
            prompt.properties.owner === 'opponent' &&
            rerollsDice(prompt) &&
            opponentRerolls(this.player)
        ) {
            // the opposing dice worth re-rolling, as the action scorer counted them (costs are
            // paid before targets are chosen, so the bot's ready dice are those it has left)
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            const model = BoardModel.fromPlayer(this.player);
            const own = this.player.dice.filter((die) => !die.exhausted);
            selectPool = BotReroll.choose(this.player, legal, own, numDice, model).dice;
        } else if (prompt.properties.owner === 'self' && resolvesDice(prompt)) {
            // dice whose powers it resolves (Rayward Recruit, Blessing of Lightning: exhausted
            // divine dice): as many of the legal dice as the prompt takes, as the action scorer
            // counted them
            diceToResolve(prompt).forEach((die) => prompt.selectDie(die));
        } else if (prompt.properties.owner === 'self') {
            // choose basic dice
            selectPool = this.player.dice.filter((d) => d.level === Level.Basic);
        } else if (prompt.properties.owner !== 'opponent' && rerollsDice(prompt)) {
            // a re-roll of a player's dice (Magnificence): its own ready basic dice, which
            // come up better two times in three
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            selectPool = diceToReroll(legal, this.player);
        } else if (prompt.properties.owner === 'opponent' && lowersDice(prompt)) {
            // the opposing dice that switch off the opponent's reactions (illusion power)
            const legal = prompt.selector.getAllLegalTargets(prompt.context);
            selectPool = this.lowering.choose(legal, numDice);
        }

        for (let i = 0; i < numDice && i < selectPool.length; i++) {
            prompt.selectDie(selectPool[i]);
        }

        // prompt.source is card
        prompt.fireOnSelect();
    }
}

// how many dice the prompt takes: some cards give it as a function (Shadow Spirit's Trickery)
function diceCount(prompt) {
    const count = prompt.properties.numDice;
    return typeof count === 'function' ? count(prompt.context) : count;
}

function opponentRerolls(player) {
    return !!(player.profile && player.profile.opponentRerolls);
}

// a prompt that must take exactly its number of dice when it can: no choice is left to make
function forced(prompt) {
    return prompt.properties.mode === 'exactly';
}

function lowerOwnDice(player) {
    return !!(player.profile && player.profile.lowerOwnDice);
}

/**
 * The bot's own dice to lower, at most `count`: dice that can go down a level, class dice
 * before power dice, so the power dice keep their powers; ready dice only, unless
 * `exhaustedToo` (a forced lowering takes any legal die).
 */
function ownDiceToLower(dice, count, exhaustedToo = false) {
    const rank = (die) => (die.level === Level.Class ? 0 : die.level === Level.Power ? 1 : 2);
    return dice
        .filter((die) => die.level !== Level.Basic && (exhaustedToo || !die.exhausted))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, Math.max(0, count));
}

// the damage an interrupt to damage being applied answers, or no limit
function pendingDamage(context) {
    const event = context && context.event;
    return event && event.name === 'onDamageApplied' && typeof event.amount === 'number'
        ? event.amount
        : Infinity;
}

function lowersDice(prompt) {
    return [].concat(prompt.properties.gameAction || []).some((action) => isLowering(action));
}

function resolvesDice(prompt) {
    const actions = [].concat(prompt.properties.gameAction || []);
    return actions.length > 0 && actions.every((action) => action.name === 'resolveDie');
}

// the legal dice, as many as the prompt takes: a single-die prompt has no numDice in its
// properties, only in its selector
function diceToResolve(prompt) {
    const legal = prompt.selector.getAllLegalTargets(prompt.context);
    const limit = prompt.selector.numDice;
    const count = typeof limit === 'function' ? limit(prompt.context) : limit;
    return legal.slice(0, count > 0 ? count : 1);
}

function rerollsDice(prompt) {
    const actions = [].concat(prompt.properties.gameAction || []);
    return actions.length > 0 && actions.every((action) => action.name === 'rerollDice');
}

// the player's ready basic dice among the legal dice: a re-roll can only improve them
function diceToReroll(dice, player) {
    return dice.filter(
        (die) => die.owner === player && !die.exhausted && die.level === Level.Basic
    );
}

function isLowering(action) {
    return action.name === 'changeDie' && action.change === 'lower';
}

module.exports = BotDicePromptStrategy;
module.exports.isLowering = isLowering;
module.exports.diceToReroll = diceToReroll;
module.exports.ownDiceToLower = ownDiceToLower;
module.exports.pendingDamage = pendingDamage;
