const { BattlefieldTypes, Magic } = require('../../constants');
const Dice = require('../dice');
const Die = require('../Die');
const PlayAllyAction = require('../BaseActions/PlayAllyAction');
const PlayReadySpellAction = require('../BaseActions/PlayReadySpellAction');
const BotActionScorer = require('./BotActionScorer');
const BotBrain = require('./BotBrain');
const BotCostDice = require('./BotCostDice');
const { damageMultiplier, preventsAllDamage, remainingLife, unitValue } = require('./BotCombat');
const { diceCost } = require('./BotEvaluation');
const BotAttackPlanner = require('./BotAttackPlanner');
const BotDiceLowering = require('./BotDiceLowering');
const BotMeditation = require('./BotMeditation');
const BotSimulation = require('./BotSimulation');

// the expected reaction harm (BotDiceLowering) the illusion power must switch off to be used:
// a quarter of a reaction's harm, so a reaction spell at least 1 in 4 likely to be in hand
const IllusionMinValue = 1;
// how much more than the best affordable action an action must score for the bot to meditate
// for it instead (profile setting meditateForBetter): what the side action and the card
// meditated are worth
const MeditateMargin = 1;
// what a die is worth ready in the pool (BotEvaluation's readyDie), which a die power spends
const ReadyDieValue = 0.4;
// what a charm, divine or astral die on a unit, or a card drawn by the sympathy power, is
// worth: one attack, one damage prevented, one card
const DiePowerEffect = 1;
// with the removalRisk profile setting: a unit that took at least this many dice to bring into
// play is valuable, a target for the opponent's cheaper removal
const ValuableUnitDice = 3;
// keep this many cards in the deck before drawing more with the sympathy power
const DrawReserve = 8;

/**
 * Chooses the bot's next step in its turn's action window: use a card, attack, or end the turn.
 */
class BotTurnPolicy {
    constructor(player, brain = new BotBrain()) {
        this.player = player;
        this.brain = brain;
        this.meditation = new BotMeditation(player);
        this.scorer = new BotActionScorer(player);
        this.lowering = new BotDiceLowering(player);
    }

    /**
     * @param {Object} window - the ActionWindow
     * @param {Set<string>} tried - keys (see actionKey) of the actions already tried this turn
     * @returns {{type: 'action', action: Object}|{type: 'meditate', dice: Object[], cards: Array}|{type: 'attack', target: Object, attackers: Object[]}|{type: 'end'}}
     */
    chooseTurnStep(window, tried) {
        this.costPlan = null;
        if (this.player.anyEffect('mustAttack') && window.canAttack()) {
            const attack = this.chooseAttack(true);
            if (attack) {
                return attack;
            }
        }

        const profile = this.player.profile || {};
        const roundWanted =
            profile.meditateForRound || profile.planCostDice
                ? this.wantedActions(this.player.getAllActions({ ignoreDiceCost: true }), tried)
                : [];
        // with planCostDice, the costs of the step chosen are paid so that the dice left pay for
        // as much as possible of the rest of the round's plan (BotCostDice)
        this.costPlan = profile.planCostDice ? BotCostDice.plan(roundWanted, this.player) : null;
        const roundMeditation = this.chooseRoundMeditation(roundWanted);
        if (roundMeditation) {
            return { type: 'meditate', dice: roundMeditation.dice, cards: roundMeditation.cards };
        }

        const action = this.chooseAction(tried);
        const boostFirst = this.boostBeforeSide(action, window);
        if (boostFirst) {
            return boostFirst;
        }

        const attackFirst = this.attackBefore(action, window);
        if (attackFirst) {
            return attackFirst;
        }

        if (action && profile.meditateForBetter) {
            // meditating may pay for something better than the best the dice pay for now
            const meditation = this.chooseMeditation(tried, action.weight + MeditateMargin);
            if (meditation) {
                return { type: 'meditate', dice: meditation.dice, cards: meditation.cards };
            }
        }

        if (action) {
            return { type: 'action', action };
        }

        const meditation = this.chooseMeditation(tried);
        if (meditation) {
            return { type: 'meditate', dice: meditation.dice, cards: meditation.cards };
        }

        if (window.canAttack()) {
            // with turnEffects, a held boost that adds to the attack comes just before it (one
            // that makes an attack worth making, when none is, too)
            const boost = this.boostFor();
            if (boost) {
                return { type: 'action', action: boost };
            }

            const attack = this.chooseAttack();
            if (attack) {
                return attack;
            }
        }

        const lastChance = this.lastChanceAction();
        if (lastChance) {
            return { type: 'action', action: lastChance };
        }

        return { type: 'end' };
    }

    /**
     * When the bot is about to pass (its turn ends with the main action unused), the best action
     * it held back: a side-action unit (sideUnitTempo), so its dice are not left unused and the
     * unit is there to block and attack later, or an action on exhausted opposing units
     * (exhaustedTargetsLater), as no better target can come once the bot has passed.
     * @returns {Object|null}
     */
    lastChanceAction() {
        const held = [...(this.heldUnits || []), ...(this.heldForLater || [])];
        if (!this.player.actions.main || held.length === 0) {
            return null;
        }

        return held.reduce((best, action) => (action.weight > best.weight ? action : best));
    }

    /**
     * With the exhaustedTargetsLater profile setting, an action whose chosen targets are all
     * exhausted opposing units is held back while the opponent can still act this round: such a
     * unit cannot attack or block again this round, so it can be dealt with later in the round,
     * and a more valuable target may come into play or ready before then. Feedback on the bot
     * (December 2026): Aradel's Water Blast, once a round, used early in the round on an
     * exhausted Ruin Dweller rather than kept for what came next. The bot uses the action once
     * the opponent has passed, or before it passes itself (lastChanceAction). Held actions are
     * kept in heldForLater.
     *
     * With wastedDamageLater, the same goes for an action whose damage destroys only cheap
     * opposing units with damage to spare (wastesDamage).
     * @param {Object[]} wanted - the actions the bot wants, best first
     * @returns {Object[]} those it takes now, best first
     */
    holdForLater(wanted) {
        this.heldForLater = [];
        const result = [];
        for (const action of wanted) {
            if (this.targetsOnlyExhausted(action) || this.wastesDamage(action)) {
                this.heldForLater.push(action);
            } else {
                result.push(action);
            }
        }

        return result;
    }

    // with exhaustedTargetsLater: whether the action's chosen targets (as the scorer read them,
    // in wantedActions) are all exhausted opposing units, while the opponent can still act
    targetsOnlyExhausted(action) {
        const profile = this.player.profile || {};
        const opponent = this.player.opponent;
        if (!profile.exhaustedTargetsLater || !opponent || opponent.passedMain) {
            return false;
        }

        const targets = (this.chosenTargets && this.chosenTargets.get(action)) || [];
        return (
            targets.length > 0 &&
            targets.every(
                (card) =>
                    card.controller === opponent &&
                    BattlefieldTypes.includes(card.type) &&
                    card.exhausted
            )
        );
    }

    /**
     * With the wastedDamageLater profile setting, while the opponent can still act: whether the
     * action's chosen targets (as the scorer read them) are all opposing units that its damage
     * destroys with damage to spare, each worth (attack and life left, BotCombat.unitValue) no
     * more than the damage it takes. Part of the damage is lost on such a unit, which poses
     * little threat, and a target that takes all of it may come later in the round. Feedback on
     * the bot (December 2026): Aradel's Water Blast (2 damage, once a round), the bot's first
     * move of the round, on a 1/1 Ritualist, 1 damage for its die.
     */
    wastesDamage(action) {
        const profile = this.player.profile || {};
        const opponent = this.player.opponent;
        if (!profile.wastedDamageLater || !opponent || opponent.passedMain) {
            return false;
        }

        const targets = (this.chosenTargets && this.chosenTargets.get(action)) || [];
        const overkill = (this.chosenOverkill && this.chosenOverkill.get(action)) || [];
        return (
            targets.length > 0 &&
            targets.every((card) => {
                const kill = overkill.find((o) => o.card === card);
                return (
                    card.controller === opponent &&
                    BattlefieldTypes.includes(card.type) &&
                    !!kill &&
                    unitValue(card) <= kill.dealt
                );
            })
        );
    }

    /**
     * With the sideUnitTempo profile setting, the actions that put a unit into play with the
     * side action are held back unless the unit attacks this turn: the best attack the bot
     * could make with it in play includes it, and is worth more than the best action that
     * takes the main action (as attackBefore weighs them). Such a unit's worth is the tempo of
     * an attacker the opponent did not see coming; played a turn early, it is open to their
     * removal before it attacks (Light Swordsman, 1 life, to Fire Adaptation's 1 damage).
     * Held actions are kept in heldUnits, best first, for lastChanceAction.
     * @param {Object[]} wanted - the actions the bot wants, best first
     * @returns {Object[]} those it takes now, best first
     */
    holdSideUnits(wanted) {
        this.heldUnits = [];
        const profile = this.player.profile || {};
        if (!profile.sideUnitTempo) {
            return wanted;
        }

        const bestMain = wanted.find(usesMainAction);
        const result = [];
        for (const action of wanted) {
            const unit = this.sideUnit(action);
            if (unit && !this.attacksThisTurn(unit, bestMain ? bestMain.weight : 0)) {
                this.heldUnits.push(action);
            } else {
                result.push(action);
            }
        }

        return result;
    }

    // with sideUnitTempo: whether the action puts a unit into play with the side action that
    // would not attack this turn, so is not worth meditating for
    isHeld(action) {
        if (this.targetsOnlyExhausted(action)) {
            return true;
        }

        if (!(this.player.profile && this.player.profile.sideUnitTempo)) {
            return false;
        }

        const unit = this.sideUnit(action);
        return !!unit && !this.attacksThisTurn(unit, 0);
    }

    /**
     * The unit an action puts into play using the side action and not the main one: an ally
     * played from hand, or the conjuration a summon ability places. Null for any other action.
     */
    sideUnit(action) {
        const costs = action.cost || [];
        if (usesMainAction(action) || !costs.some((cost) => cost.actionType === 'side')) {
            return null;
        }

        if (action instanceof PlayAllyAction) {
            return action.card;
        }

        const context = action.createContext ? action.createContext(this.player) : null;
        for (const gameAction of [].concat(action.gameAction || [])) {
            if (gameAction.name !== 'summon') {
                continue;
            }

            if (context) {
                gameAction.update(context);
            }

            const conjuration = this.player.archives.find((c) => c.id === gameAction.conjuration);
            if (conjuration) {
                return conjuration;
            }
        }

        return null;
    }

    /**
     * Whether the unit, once in play, attacks this turn: the main action is still to come, and
     * the best attack the planner sees with the unit among the attackers includes it and
     * outweighs the best main action (attackWeight, as attackBefore).
     */
    attacksThisTurn(unit, mainWeight) {
        const profile = this.player.profile || {};
        // a unit with no attack may attack in a group, through Group Tactics
        const { groupTactics } = BotAttackPlanner;
        const mayAttack = (u) => u.attack > 0 || (profile.groupTactics && groupTactics(u) > 0);
        if (!this.player.actions.main || !profile.plannedAttack || !mayAttack(unit)) {
            return false;
        }

        const planner = this.attackPlanner(profile);
        const attackers = [
            ...this.player.unitsInPlay.filter((u) => u.canAttack() && mayAttack(u)),
            unit
        ];
        const best = [
            ...planner.unitAttacks(attackers.filter((u) => u.attack > 0)),
            ...planner.pbAttacks(attackers)
        ].sort((a, b) => b.score - a.score)[0];
        if (!best || best.score <= 0 || !best.attackers.includes(unit)) {
            return false;
        }

        const weight = profile.attackWeight || 0;
        return weight > 0 ? best.score * weight >= mainWeight : mainWeight <= 0;
    }

    /**
     * With the attackWeight profile setting, an attack worth more than the best action that
     * would use the main action instead (BotAttackPlanner's score times attackWeight, against
     * the action's score: both are changes in unit value), so the bot can attack before it has
     * played everything it wants. Actions that leave the main action, such as a die power that
     * clears a blocker, still come first.
     * @returns {Object|null} the attack, or null to go on as without the setting
     */
    attackBefore(action, window) {
        const weight = this.player.profile && this.player.profile.attackWeight;
        if (!weight || !action || !usesMainAction(action) || !window.canAttack()) {
            return null;
        }

        // with turnEffects, a held attack boost counts for the attack it would be used with:
        // its weight is what it adds to the best attack (already times attackWeight)
        const boost = this.boostFor();
        const attack = this.chooseAttack();
        if (!attack && !boost) {
            return null;
        }

        const score =
            (attack ? attack.score * weight + this.removalRisk(attack) : 0) +
            (boost ? boost.weight : 0);
        if (score >= action.weight) {
            return boost ? { type: 'action', action: boost } : attack;
        }

        return this.chooseFreeAttack();
    }

    /**
     * With the turnEffects profile setting, an attack boost for the turn (Full Moon, Strengthen:
     * the scorer marks them) is held back from the actions the bot takes, as it is gone at the
     * end of the turn: the bot uses it only just before an attack it adds to (boostFor).
     * Massive Growth, a fleeting alteration, lasts the round, so is not held.
     * @param {Object[]} wanted - the actions the bot wants, best first
     * @returns {Object[]} those it may take now, best first
     */
    holdBoosts(wanted) {
        this.heldBoosts = [];
        if (!(this.player.profile && this.player.profile.turnEffects)) {
            return wanted;
        }

        const boosts = this.turnBoosts || new Set();
        this.heldBoosts = wanted.filter((action) => boosts.has(action));
        return wanted.filter((action) => !boosts.has(action));
    }

    /**
     * With turnEffects: a held attack boost worth more than the side action the bot would take
     * instead (Harold Westraven's ability), while the main action is there for the attack it is
     * for, comes first: both need the side action.
     * @returns {{type: 'action', action: Object}|null}
     */
    boostBeforeSide(action, window) {
        const boost = this.boostFor();
        if (
            !boost ||
            !action ||
            usesMainAction(action) ||
            !usesSideAction(action) ||
            !this.player.actions.main ||
            !window.canAttack() ||
            boost.weight <= action.weight
        ) {
            return null;
        }

        return { type: 'action', action: boost };
    }

    /**
     * The held attack boost to use before attacking, the one that adds most to the best attack
     * (its weight), or null. Each use plans the attack again with the unit boosted, so a second
     * boost is weighed against that.
     */
    boostFor() {
        return (this.heldBoosts || [])[0] || null;
    }

    /**
     * With the freeAttacks profile setting: a unit attack that kills its target and costs the
     * bot nothing (BotAttackPlanner.chooseFreeAttack) comes before an action that takes the main
     * action, whatever that action scores, as players take such a kill first: the action can
     * wait for the bot's next turn, the kill may not still be there.
     * @returns {Object|null}
     */
    chooseFreeAttack() {
        const profile = this.player.profile;
        if (!profile || !profile.freeAttacks || !profile.plannedAttack) {
            return null;
        }

        const attack = this.attackPlanner(profile).chooseFreeAttack(profile.freeAttacks);
        return (
            attack && {
                type: 'attack',
                target: attack.target,
                attackers: attack.attackers,
                score: attack.score
            }
        );
    }

    attackPlanner(profile) {
        return new BotAttackPlanner(this.player, {
            pbDamage: profile.pbDamageWeight,
            pbDamageByLife: profile.pbDamageByLife,
            blockCost: profile.blockCost,
            attackerExhaustion: profile.attackerExhaustion,
            lethalGuard: profile.lethalGuard,
            groupTactics: profile.groupTactics,
            unitAbility: profile.unitAbilityValue
        });
    }

    /**
     * With the removalRisk profile setting: what waiting to attack risks, as players attack
     * sooner with valuable units so that the opponent's cheaper removal cannot take them before
     * their value is realised: that share of the value of the attack's most valuable unit, if it
     * took ValuableUnitDice or more dice. Cheap units, as in a swarm, add nothing.
     */
    removalRisk(attack) {
        const risk = this.player.profile && this.player.profile.removalRisk;
        if (!risk || attack.score <= 0) {
            return 0;
        }

        const valuable = attack.attackers.filter((unit) => diceCost(unit) >= ValuableUnitDice);
        if (valuable.length === 0) {
            return 0;
        }

        return risk * Math.max(...valuable.map((unit) => unitValue(unit)));
    }

    chooseAction(tried) {
        const wanted = this.holdBoosts(
            this.holdForLater(
                this.holdSideUnits(this.wantedActions(this.player.getAllActions(), tried))
            )
        );
        const simulation = BotSimulation.settings(this.player);
        if (simulation && this.player.actions.main && wanted.some(usesMainAction)) {
            // with simulateMain, the best main actions are judged by playing them in a copy
            this.simulation = this.simulation || new BotSimulation(this.player, simulation);
            return this.simulation.rescore(wanted, usesMainAction, this.scorer)[0] || null;
        }

        return this.bookBeforeSummon(wanted) || wanted[0] || null;
    }

    /**
     * With the booksFirst profile setting ('firstRound' in round 1 only, true in every round):
     * when the best action summons a conjuration, the best ready spell the bot wants to play
     * from hand comes first, if its dice still leave the summon payable, as players set out all
     * their books before they summon, most of all in round 1: the summon can
     * still be used on a later turn of the round, while a book out sooner hides less of the
     * plan and keeps the dice for answers. The scorer may rank the book lower, as its uses are
     * counted at a share and spread over the rounds left.
     * @param {Object[]} wanted - the actions the bot wants, best first
     * @returns {Object|null} the book to play instead, or null
     */
    bookBeforeSummon(wanted) {
        const setting = this.player.profile && this.player.profile.booksFirst;
        if (
            !setting ||
            (setting === 'firstRound' && this.player.game.round !== 1) ||
            wanted.length < 2
        ) {
            return null;
        }

        const summon = wanted[0];
        if (!this.summons(summon)) {
            return null;
        }

        const book = wanted.find((a) => a instanceof PlayReadySpellAction);
        if (!book) {
            return null;
        }

        const bookDice = Dice.matchDice(this.player.dice, diceReq(book, this.player), true);
        const left = this.player.dice.filter((d) => !bookDice.includes(d));
        return Dice.canMatch(left, diceReq(summon, this.player)) ? book : null;
    }

    // whether the action is an ability that summons a conjuration (not an ally played)
    summons(action) {
        if (action instanceof PlayAllyAction || action instanceof PlayReadySpellAction) {
            return false;
        }

        return []
            .concat(action.gameAction || [])
            .some((gameAction) => gameAction.name === 'summon');
    }

    /**
     * A meditation that pays for an action the bot wants but cannot afford with its dice as
     * they are (profile setting meditateForDice).
     * @param {Set<string>} tried
     * @param {number} [minWeight] - only for an action scoring above this
     */
    chooseMeditation(tried, minWeight = 0) {
        if (!(this.player.profile && this.player.profile.meditateForDice)) {
            return null;
        }

        const wanted = this.wantedActions(
            this.player.getAllActions({ ignoreDiceCost: true }),
            tried
        ).filter((a) => a.weight > minWeight && !this.isHeld(a));
        return this.meditation.plan(wanted);
    }

    /**
     * With the meditateForRound profile setting (a margin, 0 for off), a meditation that lets
     * the dice pay for more of the actions the bot wants, counted together (BotMeditation
     * planForRound).
     * @param {Object[]} wanted - the actions the bot wants this round, dice cost ignored
     */
    chooseRoundMeditation(wanted) {
        const margin = this.player.profile && this.player.profile.meditateForRound;
        if (!margin) {
            return null;
        }

        return this.meditation.planForRound(wanted, margin);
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
        // the targets the scorer read for each action, for exhaustedTargetsLater, and the
        // units its damage overkills, for wastedDamageLater
        this.chosenTargets = new Map();
        this.chosenOverkill = new Map();
        // the attack boosts for the turn, for turnEffects (holdBoosts)
        this.turnBoosts = new Set();
        if (this.player.profile && this.player.profile.scoredActions) {
            // the brain still rules out actions that cannot resolve; the scorer ranks the rest
            params.legalActions
                .filter((a) => a.weight > 0 && !(a.card instanceof Die))
                .forEach((a) => {
                    a.weight = this.scorer.score(a);
                    this.chosenTargets.set(a, this.scorer.lastTargets || []);
                    this.chosenOverkill.set(a, this.scorer.lastOverkill || []);
                    if (this.scorer.lastTurnBoost) {
                        this.turnBoosts.add(a);
                    }
                });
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
            const attack = this.attackPlanner(profile).chooseAttack();
            if (attack || !forced) {
                return (
                    attack && {
                        type: 'attack',
                        target: attack.target,
                        attackers: attack.attackers,
                        score: attack.score
                    }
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
        if (action.card.magic === Magic.Illusion) {
            return this.weightIllusionPower(action);
        }

        if (this.player.profile && this.player.profile.moreDicePowers) {
            return this.weightSpareDicePower(action);
        }

        const context = action.createContext(this.player);
        const kills = this.player.opponent.unitsInPlay.some(
            (unit) =>
                action.targets.some((target) => target.selector.canTarget(unit, context)) &&
                (unit.armor || 0) < 1 &&
                !preventsAllDamage(unit) &&
                remainingLife(unit) <= damageMultiplier(unit)
        );
        return kills ? 0.9 : 0;
    }

    /**
     * With moreDicePowers, a die power is used with a spare die (one no affordable action needs,
     * isSpare): what its effect is worth, less the ready die it spends. The natural power is
     * worth the unit it destroys, so a spare die clears a blocker before the bot attacks;
     * with a die that is not spare it still comes after the cards, as without the setting.
     */
    weightSpareDicePower(action) {
        const die = action.card;
        const context = action.createContext(this.player);
        const targets = (side) =>
            side.unitsInPlay.filter((unit) =>
                action.targets.some((target) => target.selector.canTarget(unit, context))
            );
        const spare = this.isSpare(die);
        switch (die.magic) {
            case Magic.Natural: {
                const killed = targets(this.player.opponent).filter(
                    (unit) =>
                        (unit.armor || 0) < 1 &&
                        !preventsAllDamage(unit) &&
                        remainingLife(unit) <= damageMultiplier(unit)
                );
                if (killed.length === 0) {
                    return 0;
                }

                if (!spare) {
                    return 0.9;
                }

                return Math.max(...killed.map((unit) => unitValue(unit))) - ReadyDieValue;
            }
            case Magic.Charm:
                return spare && targets(this.player.opponent).some((unit) => unit.attack > 0)
                    ? DiePowerEffect - ReadyDieValue
                    : 0;
            case Magic.Divine:
                return spare && targets(this.player).some((unit) => !unit.exhausted)
                    ? DiePowerEffect - ReadyDieValue
                    : 0;
            case Magic.Astral:
                return spare &&
                    (targets(this.player).length > 0 ||
                        action.targets.some((target) =>
                            target.selector.canTarget(this.player.phoenixborn, context)
                        ))
                    ? DiePowerEffect - ReadyDieValue
                    : 0;
            case Magic.Sympathy:
                return spare && this.player.deck.length >= DrawReserve
                    ? DiePowerEffect - ReadyDieValue
                    : 0;
            default:
                return 0;
        }
    }

    /**
     * The illusion dice power is worth using when the opposing dice it lowers switch off more
     * expected harm from the opponent's reactions than the die is worth to the bot. Like the
     * natural power, it comes after the cards the bot wants to play, and it is not used when the
     * die would pay for one of them or for a reaction spell the bot holds.
     */
    weightIllusionPower(action) {
        const die = action.card;
        if (!this.isSpare(die)) {
            return 0;
        }

        const target = action.targets[0];
        const context = action.createContext(this.player);
        const candidates = this.player.opponent.dice.filter((d) =>
            target.selector.canTarget(d, context)
        );
        const plan = this.lowering.plan(candidates, target.properties.numDice || 1);
        return plan.value >= IllusionMinValue ? 0.85 : 0;
    }

    /**
     * Whether the bot can spend this die without losing a play: each card action it could
     * afford (ignoring whether its main action is used) can still be paid without it, and it is
     * not kept back for a reaction spell.
     */
    isSpare(die) {
        if (this.player.reactionPolicy.reactionDice().includes(die)) {
            return false;
        }

        const others = this.player.dice.filter((d) => d !== die);
        return this.player
            .getAllActions({ ignoreActionCost: true })
            .filter((action) => !(action.card instanceof Die))
            .every((action) => {
                const req = diceReq(action, this.player);
                return req.length === 0 || Dice.canMatch(others, req);
            });
    }

    static actionKey(action) {
        return `${action.card.uuid}:${action.title}`;
    }
}

// the dice an action's costs ask for
function diceReq(action, player) {
    const context = action.createContext(player);
    return (action.cost || [])
        .filter((cost) => typeof cost.getDiceReq === 'function')
        .flatMap((cost) => cost.getDiceReq(context));
}

// whether the action uses the side action
function usesSideAction(action) {
    return (action.cost || []).some((cost) => cost.actionType === 'side');
}

function usesMainAction(action) {
    return (action.cost || []).some((cost) => cost.actionType === 'main');
}

module.exports = BotTurnPolicy;
