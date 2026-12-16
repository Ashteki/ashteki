const DefenceRules = require('../DefenceRules');
const BotBrain = require('./BotBrain');
const { fight, remainingLife, unitValue } = require('./BotCombat');
const BotMeditation = require('./BotMeditation');

/**
 * Chooses the bot's next step in its turn's action window: use a card, attack, or end the turn.
 */
class BotTurnPolicy {
    constructor(player, brain = new BotBrain()) {
        this.player = player;
        this.brain = brain;
        this.meditation = new BotMeditation(player);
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

        return params.legalActions.filter((a) => a.weight > 0).sort((a, b) => b.weight - a.weight);
    }

    /**
     * @param {boolean} [forced] - the bot must attack if it can
     */
    chooseAttack(forced = false) {
        const profile = this.player.profile;
        if (profile && profile.smartAttack) {
            const attack = this.chooseSmartAttack();
            if (attack || !forced) {
                return attack;
            }
        }

        const attacker = this.player.getAttacker();
        if (!attacker) {
            return null;
        }

        return { type: 'attack', target: this.player.opponent.phoenixborn, attackers: [attacker] };
    }

    /**
     * In order: an attack that should kill the phoenixborn; a unit attack that kills a unit
     * and survives; the phoenixborn with every attacker no blocker could destroy and survive;
     * a unit attack that trades up; the phoenixborn with everything, if there are more attackers
     * than blockers. Otherwise no attack.
     */
    chooseSmartAttack() {
        const attackers = this.player.unitsInPlay.filter((u) => u.canAttack());
        if (attackers.length === 0) {
            return null;
        }

        const opponent = this.player.opponent;
        const pb = opponent.phoenixborn;
        const rules = new DefenceRules();
        const blockers = opponent.unitsInPlay.filter((u) => !u.exhausted);

        // each blocker stops one attacker, the biggest first
        const attacks = attackers.map((a) => a.attack).sort((a, b) => b - a);
        const unblocked = attacks.slice(blockers.length).reduce((sum, a) => sum + a, 0);
        if (unblocked >= remainingLife(pb)) {
            return { type: 'attack', target: pb, attackers };
        }

        const unitAttacks = this.rateUnitAttacks(attackers, opponent, rules);
        const freeKill = unitAttacks.find((u) => !u.attackerDies);
        if (freeKill) {
            return this.unitAttack(freeKill);
        }

        // an attacker is safe unless a blocker could destroy it and survive
        const safe = attackers.filter(
            (a) =>
                a.attack > 0 &&
                !blockers.some((b) => {
                    const result = fight(a, b);
                    return rules.blockTest(b, a) && result.attackerDies && !result.defenderDies;
                })
        );
        if (safe.length > 0) {
            return { type: 'attack', target: pb, attackers: safe };
        }

        const trade = unitAttacks.find((u) => u.value > 0);
        if (trade) {
            return this.unitAttack(trade);
        }

        // more attackers than blockers: some damage gets through
        if (attackers.length > blockers.length) {
            return { type: 'attack', target: pb, attackers };
        }

        return null;
    }

    /**
     * Unit attacks that kill their target, best first. One that a guard could turn into a loss
     * is left out.
     */
    rateUnitAttacks(attackers, opponent, rules) {
        const targets = opponent.unitsInPlay.filter((t) => !t.anyEffect('cannotBeAttackTarget'));
        const rated = [];
        for (const attacker of targets.length > 0 ? attackers : []) {
            for (const target of targets) {
                const result = fight(attacker, target, !target.exhausted);
                const guardKills = opponent.unitsInPlay.some(
                    (g) => rules.guardTest(g, target, attacker) && fight(attacker, g).attackerDies
                );
                if (!result.defenderDies || guardKills) {
                    continue;
                }

                const value = unitValue(target) - (result.attackerDies ? unitValue(attacker) : 0);
                rated.push({ attacker, target, attackerDies: result.attackerDies, value });
            }
        }

        return rated.sort((a, b) => b.value - a.value);
    }

    unitAttack({ attacker, target }) {
        return { type: 'attack', target, attackers: [attacker] };
    }

    static actionKey(action) {
        return `${action.card.uuid}:${action.title}`;
    }
}

module.exports = BotTurnPolicy;
