const { CardType } = require('../../constants');

class BotBrain {
    weightActions(params) {
        // params.medNeeded =
        params.legalActions.forEach((a) => {
            const value = this.evaluateAction(a, params);
            a.weight = value;
            if (params.context.game.round === 1 && a.isPlayAction) {
                this.tweakWeightByCardType(a);
            }
        });
    }

    evaluateAction(action, params) {
        if (action.card.type === CardType.ActionSpell) {
            const playAction = action.card.abilities.reactions.find(
                (a) => a.properties.play === true
            );
            // don't play an action that cannot resolve targets
            if (!this.canResolve(playAction, params.context)) {
                return 0;
            }
        }

        if (this.gameActionNames(action).includes('changeDice') && params.allActions.length > 1) {
            return 0;
        }
        return 1;
    }

    /**
     * Whether an action spell's play ability has something to act on: a target it can choose,
     * or, with no target to choose (Kneel, Generosity), something its game actions can affect.
     * A spell that only has then-abilities, or no game actions, is left to the scorer.
     */
    canResolve(playAction, context) {
        if (playAction.targets.length > 0) {
            return playAction.canResolveTargets(context);
        }

        if (playAction.gameAction.length === 0) {
            return true;
        }

        const playContext = playAction.createContext(context.player);
        return playAction.gameAction.some((gameAction) => gameAction.hasLegalTarget(playContext));
    }

    /**
     * The names of the game actions an ability can take. Read from the ability's definition:
     * getGameActions() would need the ability's targets already chosen.
     */
    gameActionNames(action) {
        const gameActions = [].concat(
            action.gameAction || [],
            ...(action.targets || []).map((target) => target.properties.gameAction || [])
        );
        return gameActions.map((gameAction) => gameAction.name);
    }

    tweakWeightByCardType(action) {
        let tweakValue = 0;
        switch (action.card.type) {
            case CardType.ReadySpell:
                tweakValue = 0.5;
                break;
            case CardType.Ally:
                tweakValue = 0.4;
                break;
        }

        action.weight += tweakValue;
    }
}

module.exports = BotBrain;
