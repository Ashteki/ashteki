const Dice = require('../../dice.js');
const { Magic } = require('../../../constants.js');
const Card = require('../../Card.js');

class Ethersight extends Card {
    setupCardAbilities(ability) {
        this.entersSpellboard({
            location: 'spellboard',
            condition: (context) => !context.player.phoenixborn.isAirborne,
            target: {
                toSelect: 'die',
                autoTarget: (context) =>
                    context.player.findDie((die) => die.magic === Magic.Astral && die.exhausted),
                gameAction: ability.actions.resolveDieAbility((context) => ({
                    targetCard: context.player.phoenixborn
                }))
            }
        });

        this.forcedReaction({
            // multiple copies resolve one after another, without an order prompt
            autoResolve: true,
            when: {
                // it's my turn
                onBeginTurn: (event, context) => event.player === context.player
            },
            location: 'spellboard',
            condition: (context) => context.player.phoenixborn.isAirborne,
            target: {
                activePromptTitle: 'Choose a die to lower one level',
                optional: true,
                targetsPlayer: true,
                toSelect: 'die',
                // opponent's dice only, unless the player allows their own in settings
                dieCondition: (die, context) =>
                    die.owner === context.player.opponent ||
                    !!context.player.optionSettings?.allowEthersightOwnDice,
                mode: 'upTo',
                numDice: 1,
                gameAction: ability.actions.lowerDie()
            },
            message: '{0} uses {1} to lower {2}',
            messageArgs: (context) => [
                context.player,
                context.source,
                Dice.changeMessage(context.game, context.target)
            ]
        });
    }
}

Ethersight.id = 'ethersight';

module.exports = Ethersight;
