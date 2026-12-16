const BotActionScorer = require('./BotActionScorer');
const BotBrain = require('./BotBrain');
const { remainingLife } = require('./BotCombat');
const BotAttackPlanner = require('./BotAttackPlanner');
const BotMeditation = require('./BotMeditation');
const Die = require('../Die');

/**
 * Chooses the bot's next step in its turn's action window: use a card, attack, or end the turn.
 */
class BotTurnPolicy {
    constructor(player, brain = new BotBrain()) {
        this.player = player;
        this.brain = brain;
        this.meditation = new BotMeditation(player);
        this.scorer = new BotActionScorer(player);
    }

    /**
     * @param {Object} window - the ActionWindow
     * @param {Set<string>} tried - keys (see actionKey) of the actions already tried this turn
     * @returns {{type: 'action', action: Object}|{type: 'meditate', dice: Object[]}|{type: 'attack', target: Object, attackers: Object[]}|{type: 'end'}}
     */
    chooseTurnStep(window, tried) {
        if (this.player.anyEffect('mustAttack') && window.canAttack()) {
            const attack = this.chooseAttack(true);
            if (attack) {
                return attack;
            }
        }

        const action = this.chooseAction(tried);
        if (action) {
            return { type: 'action', action };
        }

        const meditation = this.chooseMeditation(tried);
        if (meditation) {
            return { type: 'meditate', dice: meditation.dice };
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
        return this.wantedActions(this.player.getAllActions(), tried)[0] || null;
    }

    /**
     * A meditation that pays for an action the bot wants but cannot afford with its dice as
     * they are (profile setting meditateForDice).
     */
    chooseMeditation(tried) {
        if (!(this.player.profile && this.player.profile.meditateForDice)) {
            return null;
        }

        const wanted = this.wantedActions(
            this.player.getAllActions({ ignoreDiceCost: true }),
            tried
        );
        return this.meditation.plan(wanted);
    }

    /**
     * The actions worth taking, best first.
     */
    wantedActions(actions, tried) {
        const params = {
            legalActions: actions.filter((a) => !tried.has(BotTurnPolicy.actionKey(a))),
            allActions: this.player.getAllActions({
                ignoreDiceCost: true,
                ignoreActionCost: true
            }),
            context: this.player.game.getFrameworkContext(this.player)
        };

        this.brain.weightActions(params);
        if (this.player.profile && this.player.profile.scoredActions) {
            // the brain still rules out actions that cannot resolve; the scorer ranks the rest
            params.legalActions
                .filter((a) => a.weight > 0 && !(a.card instanceof Die))
                .forEach((a) => (a.weight = this.scorer.score(a)));
        }

        params.legalActions
            .filter((a) => a.card instanceof Die)
            .forEach((a) => (a.weight = this.weightDicePower(a)));

        return params.legalActions.filter((a) => a.weight > 0).sort((a, b) => b.weight - a.weight);
    }

    /**
     * @param {boolean} [forced] - the bot must attack if it can
     */
    chooseAttack(forced = false) {
        const profile = this.player.profile;
        if (profile && profile.plannedAttack) {
            const planner = new BotAttackPlanner(this.player, { pbDamage: profile.pbDamageWeight });
            const attack = planner.chooseAttack();
            if (attack || !forced) {
                return (
                    attack && { type: 'attack', target: attack.target, attackers: attack.attackers }
                );
            }
        }

        const attacker = this.player.getAttacker();
        if (!attacker) {
            return null;
        }

        return { type: 'attack', target: this.player.opponent.phoenixborn, attackers: [attacker] };
    }

    /**
     * A natural dice power is worth using when its 1 damage destroys an opposing unit, such as
     * a chump blocker in the way of an attack; below a card's weight, so cards are paid for
     * first.
     */
    weightDicePower(action) {
        const context = action.createContext(this.player);
        const kills = this.player.opponent.unitsInPlay.some(
            (unit) =>
                action.targets.some((target) => target.selector.canTarget(unit, context)) &&
                (unit.armor || 0) < 1 &&
                remainingLife(unit) <= 1
        );
        return kills ? 0.9 : 0;
    }

    static actionKey(action) {
        return `${action.card.uuid}:${action.title}`;
    }
}

module.exports = BotTurnPolicy;
