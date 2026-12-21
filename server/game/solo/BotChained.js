const { Location } = require('../../constants');
const { isChained } = require('../chained');

// the game action properties that name the conjuration an ability brings into play
const ConjurationProperties = {
    summon: 'conjuration',
    attachConjuredAlteration: 'conjuredAlteration'
};

/**
 * The Chained List rule for the bot (game/chained.js): in the first round it does not play a
 * card on the list from its hand, nor use an ability that brings a conjuration on the list
 * into play (read from the ability's own game actions, a summon or a conjured alteration).
 * BotFFStrategy keeps such cards out of its first five.
 */
class BotChained {
    /**
     * @param {Object} player - the bot
     * @param {Object} ability - the action or triggered ability
     * @param {Object} [context] - the ability's context; made for the bot if not given
     * @returns {boolean} whether using the ability now breaks the rule
     */
    static breaksRule(player, ability, context) {
        if (!player.game || player.game.round !== 1 || !ability) {
            return false;
        }

        const card = ability.card || (context && context.source);
        if (card && card.location === Location.Hand && isChained(card.id)) {
            return true;
        }

        const gameActions = []
            .concat(ability.gameAction || [])
            .filter((gameAction) =>
                Object.prototype.hasOwnProperty.call(ConjurationProperties, gameAction.name)
            );
        if (gameActions.length === 0) {
            return false;
        }

        const abilityContext =
            context || (ability.createContext ? ability.createContext(player) : null);
        return gameActions.some((gameAction) => {
            if (abilityContext) {
                gameAction.update(abilityContext);
            }

            return isChained(gameAction[ConjurationProperties[gameAction.name]]);
        });
    }
}

module.exports = BotChained;
