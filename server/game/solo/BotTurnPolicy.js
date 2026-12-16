const BotBrain = require('./BotBrain');

/**
 * Chooses the bot's next step in its turn's action window: use a card, attack, or end the turn.
 */
class BotTurnPolicy {
    constructor(player, brain = new BotBrain()) {
        this.player = player;
        this.brain = brain;
    }

    /**
     * @param {Object} window - the ActionWindow
     * @param {Set<string>} tried - keys (see actionKey) of the actions already tried this turn
     * @returns {{type: 'action', action: Object}|{type: 'attack', target: Object, attackers: Object[]}|{type: 'end'}}
     */
    chooseTurnStep(window, tried) {
        if (this.player.anyEffect('mustAttack') && window.canAttack()) {
            const attack = this.chooseAttack();
            if (attack) {
                return attack;
            }
        }

        const action = this.chooseAction(tried);
        if (action) {
            return { type: 'action', action };
        }

        if (window.canAttack()) {
            const attack = this.chooseAttack();
            if (attack) {
                return attack;
            }
        }

        return { type: 'end' };
    }

    chooseAction(tried) {
        const params = {
            legalActions: this.player
                .getAllActions()
                .filter((a) => !tried.has(BotTurnPolicy.actionKey(a))),
            allActions: this.player.getAllActions({
                ignoreDiceCost: true,
                ignoreActionCost: true
            }),
            context: this.player.game.getFrameworkContext(this.player)
        };

        this.brain.weightActions(params);

        const best = params.legalActions
            .filter((a) => a.weight > 0)
            .sort((a, b) => b.weight - a.weight);
        return best[0] || null;
    }

    chooseAttack() {
        const attacker = this.player.getAttacker();
        if (!attacker) {
            return null;
        }

        return { type: 'attack', target: this.player.opponent.phoenixborn, attackers: [attacker] };
    }

    static actionKey(action) {
        return `${action.card.uuid}:${action.title}`;
    }
}

module.exports = BotTurnPolicy;
