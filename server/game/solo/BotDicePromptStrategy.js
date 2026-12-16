const { Level } = require('../../constants');
const BotDiceLowering = require('./BotDiceLowering');

class BotDicePromptStrategy {
    constructor(player) {
        this.player = player;
        this.lowering = new BotDiceLowering(player);
    }

    execute(prompt) {
        let selectPool = [];
        // select dice depending on what it's for
        const numDice = prompt.properties.numDice;
        if (prompt.properties.owner === 'self') {
            // choose basic dice
            selectPool = this.player.dice.filter((d) => d.level === Level.Basic);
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

function lowersDice(prompt) {
    return [].concat(prompt.properties.gameAction || []).some((action) => isLowering(action));
}

function isLowering(action) {
    return action.name === 'changeDie' && action.change === 'lower';
}

module.exports = BotDicePromptStrategy;
module.exports.isLowering = isLowering;
