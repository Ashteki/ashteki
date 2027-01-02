const logger = require('../../log');
const { BattlefieldTypes, CardType, Level, Magic } = require('../../constants');
const PlayAllyAction = require('../BaseActions/PlayAllyAction');
const PlayReadySpellAction = require('../BaseActions/PlayReadySpellAction');
const PreventDamageAction = require('../GameActions/PreventDamageAction');
const SequentialAction = require('../GameActions/SequentialAction');
const ChosenDiscardCost = require('../Costs/chosendiscardcost');
const ThenAbility = require('../ThenAbility');
const AbilityTargetDie = require('../AbilityTargets/AbilityTargetDie');
const AbilityTargetPlayer = require('../AbilityTargets/AbilityTargetPlayer');
const BotDicePromptStrategy = require('./BotDicePromptStrategy');
const BotChoicePolicy = require('./BotChoicePolicy');
const BotCoverage = require('./BotCoverage');
const { BoardModel, evaluate, diceCost, modelUnitValue, Weights } = require('./BotEvaluation');
const BotControllerHarm = require('./BotControllerHarm');
const BotAlterationLoss = require('./BotAlterationLoss');
const BotFocus = require('./BotFocus');
const BotPairedTargets = require('./BotPairedTargets');
const BotReroll = require('./BotReroll');
const BotStatusTokens = require('./BotStatusTokens');
const BotTurnCopy = require('./BotTurnCopy');
const Dice = require('../dice');
const { attackGain, turnAttackBoost } = require('./BotAttackGain');
const { abilityCount, damageMultiplier, preventsAllDamage } = require('./BotCombat');

// What an action the bot could take is worth: the change it should make to the board
// evaluation (BotEvaluation), costs included. The scorer predicts the action's effect from the
// game actions it is built from, with the targets the bot's choice policy would pick. An effect
// it cannot predict is assumed to be worth its costs and a little more, as the bot used to play
// every card it could.

// what an action whose effect cannot be worked out scores
const UnknownScore = 1;
// what an effect worth something that the model has no number for (a lasting effect that
// helps, say) adds
const EffectBonus = 2;
// the share of a conjuration's value that a ready spell able to summon it adds
const SummonSpellShare = 0.5;
// what a ready spell adds in round 1, when the first five's spells are set out
const FirstRoundSpell = 2;
// what a second copy of a ready spell (focus) adds
const FocusValue = 1;
// the exhausted dice Resonance readies as it comes into play: there are always 2, as its cost
// exhausts 3
const ResonanceDice = 2;
// what each of an ally's abilities adds to its attack and life, up to MaxAllyAbilities of them
const AllyAbilityValue = 1;
const MaxAllyAbilities = 2;
// with lowerOwnDice: what lowering one of its own dice a level costs (a ready die is worth
// readyDie, 0.4; a lowered die is still ready, with a weaker face)
const LoweredDie = 0.2;
// a basic die re-rolled (Magnificence) comes up class or power two times in three: a small,
// likely gain, set by the profile's rerollValue
// with controllerHarm: what a unit that cannot block and has no attack costs its controller
const IdleUnit = 1;
// how many 'then' steps deep the thenSteps reader follows a chain (Brilliant Display builds one
// step for each damage it deals)
const MaxThenDepth = 8;
// what playing a card from hand costs, as a card: the hand refills each round, so a card kept
// mostly takes the place of one drawn
const CardPlayed = 0.25;
// with the summonUses profile setting: how many rounds a game is expected to last (bot and
// player games both average under 4), so a ready spell set out in round r has
// ExpectedRounds - r + 1 rounds of uses left, at least 1
const ExpectedRounds = 4;
// the share of those future uses counted now: dice and main actions are shared with other
// plays, and the game may end sooner
const FutureUseShare = 0.5;
// what using a spellboard ability that exhausts its card adds: a use not taken this round is
// lost, while a card kept in hand can still be played next round
const ExpiringUse = 1;

const RemovingActions = [
    'chosenDestroy',
    'destroy',
    'discard',
    'moveToBottom',
    'purge',
    'returnToDeck',
    'returnToHand'
];
const DestroyingActions = ['chosenDestroy', 'destroy'];

class BotActionScorer {
    constructor(player, policy = new BotChoicePolicy(player)) {
        this.player = player;
        this.policy = policy;
    }

    /**
     * @param {Object} action - a legal action, from getLegalActions
     * @returns {number} positive when the action is worth taking
     */
    score(action) {
        this.lastTargets = [];
        this.lastOverkill = [];
        try {
            return this.predict(action);
        } catch (error) {
            logger.warn(`Bot could not score ${action.card && action.card.name}: ${error}`);
            recordError(action);
            return UnknownScore;
        }
    }

    /**
     * What a triggered ability the bot may use (a reaction or interrupt, from a card in play or
     * a reaction spell in hand) is worth, judged in the context of the event that triggered it.
     * @param {Object} context - the TriggeredAbilityContext the ability window offers
     * @returns {number} positive when the ability is worth using
     */
    scoreTriggered(context) {
        try {
            return this.predict(context.ability, context);
        } catch (error) {
            logger.warn(`Bot could not score ${context.source && context.source.name}: ${error}`);
            recordError(context.ability, context);
            return UnknownScore;
        }
    }

    /**
     * @param {Object} action - an action, or a triggered ability when context is given
     * @param {Object} [context] - the triggered ability's context, with the event it answers
     */
    predict(action, context = null) {
        const before = BoardModel.fromPlayer(this.player);
        if (context) {
            applyPendingDamage(context.event, before);
        }

        const after = before.clone();
        // gaps: what was not read; flats: effects read as a flat bonus (for BotCoverage)
        // targets: the cards the policy's choices pick, in order (lastTargets, for the turn
        // policy's exhaustedTargetsLater); overkill: the units its damage destroys with damage
        // to spare, each with the damage dealt and the life it had left (lastOverkill, for
        // wastedDamageLater)
        const result = {
            known: false,
            unknown: false,
            extra: 0,
            gaps: [],
            flats: [],
            targets: [],
            overkill: []
        };
        this.lastTargets = result.targets;
        this.lastOverkill = result.overkill;
        // with turnEffects: whether the action is an attack boost for the turn (Full Moon), which
        // the turn policy uses only with an attack (BotTurnPolicy.boostFor)
        this.lastTurnBoost = false;

        if (context) {
            this.applyAbility(action, after, result, context);
        } else {
            this.applyEffect(action, after, result);
        }

        this.revertSwaps(result);
        if (result.unreadPayoff) {
            // what a harmful first step pays for could not be read: nothing is known
            result.known = false;
        }

        recordCoverage(action, context, result);
        if (!result.known) {
            return UnknownScore;
        }

        // with playerTargets, a use that does nothing (a summon onto a full battlefield) is not
        // worth taking for fear of losing it
        const weights = this.weights();
        const nothing =
            (result.wasted && result.extra === 0) ||
            (this.playerTargets() &&
                result.extra === 0 &&
                !result.unknown &&
                evaluate(after, weights) === evaluate(before, weights));
        const cardCost = this.applyCosts(action, after, context);
        // with payoffCosts, a use whose cost pays for nothing is not worth taking for fear of
        // losing it
        if (!context && this.summonUses() && expires(action) && !nothing && !result.noPayoff) {
            const bonus = this.player.profile.expiringUse;
            result.extra += typeof bonus === 'number' ? bonus : ExpiringUse;
        }

        return (
            evaluate(after, weights) -
            evaluate(before, weights) -
            cardCost +
            result.extra +
            (result.unknown ? UnknownScore : 0)
        );
    }

    summonUses() {
        return !!(this.player.profile && this.player.profile.summonUses);
    }

    attachedEffects() {
        return !!(this.player.profile && this.player.profile.attachedEffects);
    }

    /**
     * With attachedEffects: an alteration with no printed stat change, by the effects it gives
     * its unit: attack and life changes, kept exhausted (Star Prison, Hostage), destroyed at the
     * end of the round (Fade Away), and a flat bonus when the others it knows do what the bot
     * wants for that unit.
     */
    applyAttachedEffects(upgrade, found, model, result) {
        const unit = found.unit;
        const text = (upgrade && upgrade.cardData && upgrade.cardData.text) || '';
        if (/destroy this unit/i.test(text)) {
            // destroyed at the end of the round (Fade Away): it may still fight this round, but
            // it is as good as gone
            found.side.units.splice(found.side.units.indexOf(unit), 1);
            found.side.destroyed.push(unit);
            return;
        }

        // the other effects' worth to the unit: a flat bonus when it is what the bot wants for
        // that unit (help for its own, harm for the opponent's)
        let other = 0;
        for (const effect of this.policy.attachedEffects(upgrade)) {
            const value = BotChoicePolicy.numericValue(effect);
            if (effect.type === 'modifyAttack' && value !== null) {
                unit.attack = Math.max(0, unit.attack + value);
            } else if (effect.type === 'modifyLife' && value !== null) {
                unit.life += value;
            } else if (effect.type === 'exhausted') {
                unit.exhausted = true;
            } else {
                other += this.policy.attachedEffectWeight(effect);
            }
        }

        const mine = found.side === model.me;
        if (mine ? other > 0 : other < 0) {
            result.extra += EffectBonus;
            result.flats.push('attached effect');
        }
    }

    resolveDice() {
        return !!(this.player.profile && this.player.profile.resolveDice);
    }

    /**
     * With resolveDice: a target that resolves dice's powers (Maeve, Blessing of Lightning,
     * Galewind Hawk), read as the powers those dice would resolve, with the target the card
     * sets (Arren, Gathering Clouds), costs not paid. Each die's power is tried on a copy of
     * the board; those that do some good are resolved, best first, up to the target's number
     * (one for a single die). Each power is read with the board as it is, so a second divine
     * die may pick the same unit as the first.
     */
    applyResolveDice(target, resolveDie, context, model, result) {
        let dice;
        try {
            dice = target.properties.autoTarget
                ? [].concat(target.properties.autoTarget(context) || [])
                : target.selector.getAllLegalTargets(context);
        } catch (error) {
            unread(result, 'dice to resolve depending on an earlier step');
            return;
        }

        readProperties(resolveDie, context);
        const overrides = {};
        if (resolveDie.targetCard) {
            const card = resolveDie.targetCard;
            overrides.autoTarget = () => card;
        }

        if (resolveDie.targetCardType) {
            overrides.cardType = resolveDie.targetCardType;
        }

        const weights = this.weights();
        const before = evaluate(model, weights);
        const powers = [];
        for (const die of dice) {
            const power = die.getPowerDieAction(overrides);
            if (!power) {
                continue;
            }

            const trial = model.clone();
            const trialResult = { known: false, unknown: false, extra: 0, gaps: [], flats: [] };
            this.applyAbility(power, trial, trialResult, this.powerContext(power, context));
            const score = evaluate(trial, weights) - before + trialResult.extra;
            if (trialResult.known && score > 0) {
                powers.push({ power, score });
            }
        }

        const multi = ['upTo', 'exactly', 'unlimited'].includes(target.properties.mode);
        const limit = multi ? target.properties.numDice || dice.length : 1;
        const chosen = powers.sort((a, b) => b.score - a.score).slice(0, limit);
        if (chosen.length === 0) {
            // no die, or none whose power does any good: the step does nothing useful
            result.known = true;
            result.skipped = true;
            return;
        }

        for (const { power } of chosen) {
            this.applyAbility(power, model, result, this.powerContext(power, context));
        }

        result.known = true;
    }

    /**
     * With resolveDice: a die placed on a unit or phoenixborn, by what it does there: a divine
     * or charm die's attack change (its whileAttached effect), an astral die's prevention of
     * the next 1 damage (as a point of life).
     * @returns {boolean} false when what the die does there is not modelled (artifice)
     */
    applyAttachedDie(die, found) {
        if (die.magic === Magic.Astral) {
            if (found.pb) {
                found.side.pbLife += 1;
            } else {
                found.unit.life += 1;
            }

            return true;
        }

        const attack = this.policy
            .attachedEffects(die)
            .filter((effect) => effect.type === 'modifyAttack')
            .map((effect) => BotChoicePolicy.numericValue(effect))
            .filter((value) => value !== null);
        if (attack.length === 0 || !found.unit) {
            return false;
        }

        found.unit.attack = Math.max(
            0,
            attack.reduce((sum, value) => sum + value, found.unit.attack)
        );
        return true;
    }

    // the context a die's power resolves in, without its costs (NoCostsAbilityResolver)
    powerContext(power, context) {
        return Object.assign(power.createContext(context.player), { isResolveAbility: true });
    }

    thenSteps() {
        return !!(this.player.profile && this.player.profile.thenSteps);
    }

    areaEffects() {
        return !!(this.player.profile && this.player.profile.areaEffects);
    }

    weights() {
        const profile = this.player.profile || {};
        const unitDice = profile.unitDiceValue;
        const unitAbility = profile.unitAbilityValue;
        const harmRounds = profile.controllerHarm;
        const threatShare = profile.pbThreat;
        const diceTempo = profile.diceTempo;
        return unitDice || unitAbility || harmRounds || threatShare || diceTempo
            ? {
                  ...Weights,
                  unitDice: unitDice || 0,
                  unitAbility: unitAbility || 0,
                  harmRounds: harmRounds || 0,
                  idleUnit: harmRounds ? IdleUnit : 0,
                  threatShare: threatShare || 0,
                  diceTempo: diceTempo || 0
              }
            : Weights;
    }

    // what an ally's or conjuration's abilities add as it comes into play; with controllerHarm,
    // nothing for a unit that costs its controller, whose abilities are its drawbacks
    allyAbilityValue(card) {
        if (this.harm() && BotControllerHarm.isLiability(card)) {
            return 0;
        }

        return allyAbilityValue(card);
    }

    // with controllerHarm: whether the units the scorer adds to the board carry what they cost
    // their controller
    harm() {
        return BotControllerHarm.on(this.player);
    }

    applyCosts(action, model, context = null) {
        context = context || action.createContext(this.player);
        const dice = (action.cost || [])
            .filter((cost) => typeof cost.getDiceReq === 'function')
            .reduce((sum, cost) => sum + diceCount(cost.getDiceReq(context)), 0);
        model.me.dice = Math.max(0, model.me.dice - dice);
        const played = action.card.location === 'hand' ? CardPlayed : 0;
        return played + this.discardCost(action);
    }

    /**
     * With discardCosts: each card a cost discards from hand (Summon Black Coil, Hostage's
     * Ransom, Mind Maze's Escape) costs as a card played from hand does (CardPlayed): the hand
     * refills each round, so a card given up mostly takes the place of one drawn. A cost that
     * takes a die or a card (Gifted Rose's Reject) is left out.
     */
    discardCost(action) {
        if (!(this.player.profile && this.player.profile.discardCosts)) {
            return 0;
        }

        return (action.cost || [])
            .filter((cost) => cost instanceof ChosenDiscardCost)
            .reduce((sum, cost) => sum + (cost.amount || 1) * CardPlayed, 0);
    }

    applyEffect(action, model, result) {
        const card = action.card;
        if (action instanceof PlayAllyAction) {
            if (!this.player.isBattlefieldFull()) {
                model.me.units.push(newUnit(card, this.harm()));
                if (this.entersPlayAbilities()) {
                    this.applyEntersPlay(card, model, result);
                } else {
                    result.extra += this.allyAbilityValue(card);
                    if (this.playerTargets()) {
                        this.applyEntersPlaySummons(card, model, result);
                    }
                }
            }

            result.known = true;
            return;
        }

        if (action instanceof PlayReadySpellAction) {
            this.applyReadySpell(card, model, result);
            return;
        }

        let ability = action;
        if (card.type === CardType.ActionSpell && action.isPlayAction) {
            ability = card.abilities.reactions.find((a) => a.properties.play === true);
            if (!ability) {
                result.gaps.push('no play ability');
                return;
            }

            // a play condition that fails leaves the spell doing nothing when it is played
            // (Take to the Skies with its phoenixborn ready): known to do nothing
            const condition = ability.properties.condition;
            if (condition && !condition(ability.createContext(this.player))) {
                result.known = true;
                return;
            }
        }

        this.applyAbility(ability, model, result);
    }

    applyReadySpell(card, model, result) {
        result.known = true;
        if (this.focusAbilities() && BotFocus.focusesAnother(card)) {
            // Resonance takes no place of its own: it focuses the spell it goes under, which
            // counts if the spell has a focus ability, and readies 2 dice (its own cost's)
            if (BotFocus.focusTargets(this.player, card).length > 0) {
                result.extra += FocusValue;
            }

            model.me.dice += ResonanceDice;
            return;
        }

        if (model.me.spells.has(card.name)) {
            // with focusAbilities, a second copy of a spell with no focus ability adds nothing
            if (!this.focusAbilities() || BotFocus.hasFocusAbility(card)) {
                result.extra += FocusValue;
            }

            return;
        }

        model.me.spells.add(card.name);
        result.extra += BotReroll.tokenSpellValue(this.player, card, model);
        if (this.summonUses()) {
            result.extra += this.summonUsesValue(card);
            return;
        }

        result.extra += this.summonValue(card) * SummonSpellShare;
        if (this.player.game.round === 1) {
            result.extra += FirstRoundSpell;
        }
    }

    /**
     * With summonUses: what a summon spell set out now is worth over the rounds likely left,
     * each round's use worth its conjuration (attack, life and abilities) less the dice it
     * costs, for as many rounds as there are copies of the conjuration in archives. A spell
     * that summons nothing is worth what the board evaluation gives any ready spell.
     */
    summonUsesValue(card) {
        const weights = this.weights();
        const roundsLeft = Math.max(1, ExpectedRounds - this.player.game.round + 1);
        let best = 0;
        for (const ability of card.abilities.actions) {
            for (const gameAction of ability.gameAction || []) {
                if (gameAction.name !== 'summon') {
                    continue;
                }

                const context = ability.createContext(this.player);
                readProperties(gameAction, context);
                const conjuration = this.conjuration(gameAction);
                if (!conjuration) {
                    continue;
                }

                const copies = this.player.archives.filter((c) => c.id === conjuration.id).length;
                const perUse =
                    modelUnitValue(newUnit(conjuration, this.harm()), weights) +
                    this.allyAbilityValue(conjuration) -
                    abilityDice(ability, context) * weights.readyDie;
                const uses = Math.min(roundsLeft, copies);
                best = Math.max(best, perUse * uses * FutureUseShare);
            }
        }

        return best;
    }

    // the value of the best conjuration the card's abilities summon
    summonValue(card) {
        const weights = this.weights();
        return card.abilities.actions
            .flatMap((ability) =>
                (ability.gameAction || [])
                    .filter((gameAction) => gameAction.name === 'summon')
                    .map((gameAction) => {
                        readProperties(gameAction, ability.createContext(this.player));
                        return this.conjuration(gameAction);
                    })
            )
            .filter(Boolean)
            .reduce(
                (best, c) => Math.max(best, modelUnitValue(newUnit(c, this.harm()), weights)),
                0
            );
    }

    conjuration(summon) {
        return this.player.archives.find((c) => c.id === summon.conjuration);
    }

    applyAbility(ability, model, result, context = null, depth = 0) {
        context = context || ability.createContext(this.player);
        if (BotTurnCopy.on(this.player) && BotTurnCopy.isCopier(ability.card)) {
            this.applyTurnCopy(ability, context, result);
            return;
        }

        const then = ability.properties && ability.properties.then;
        const readThen = this.thenSteps() && !!then;
        // with areaEffects, the chain of 'then' steps after an area effect, or holding one, is
        // followed
        const ownArea = (ability.targets || []).some((t) => isAreaTarget(t.properties));
        const steps = this.areaEffects() && !this.thenSteps() ? areaThenSteps(then, ownArea) : [];
        // the flags below are this step's: a 'then' step read below sets its own
        const outer = {
            followedBy: result.followedBy,
            payFirst: result.payFirst,
            skipped: result.skipped,
            chosen: result.chosen,
            chosenDice: result.chosenDice,
            paid: result.paid
        };
        // a 'then' effect follows, which the model does not follow: a first step that only
        // costs (destroying the bot's own unit, say) may pay for it
        result.followedBy = !!then && steps.length === 0 && !readThen;
        // when the steps are followed, a first step that costs is counted as the choice the
        // policy would make
        result.payFirst = steps.length > 0 || readThen;
        // set when a target finds nothing worth choosing: the step does nothing, so a 'then'
        // after it does not follow
        result.skipped = false;
        result.chosen = null;
        // with lowerOwnDice, the dice a die target lowers, for the 'then' step after it
        result.chosenDice = null;
        // set when a target's harmful choice is counted as paying for the 'then' steps
        result.paid = false;
        for (const gameAction of ability.gameAction || []) {
            readProperties(gameAction, context);
            this.applyPlayerAction(gameAction, model, result, context);
        }

        for (const target of ability.targets || []) {
            this.applyTarget(target, context, model, result);
        }

        for (const step of steps) {
            this.applyThenStep(step, context, model, result);
        }

        if (readThen) {
            const before = result.paid && this.payoffCosts() ? this.standing(model, result) : null;
            this.applyThen(then, context, model, result, depth + 1);
            if (before !== null && this.standing(model, result) <= before) {
                result.noPayoff = true;
            }
        } else if (result.followedBy) {
            result.gaps.push('then step left out');
        }

        Object.assign(result, outer);
    }

    /**
     * With turnCopies: Hope Everthorn's Duplicate, a copy of one of the bot's conjurations that
     * is destroyed at the end of the turn, scored by the copy worth most (BotTurnCopy.value).
     * When what it leaves behind is worth its dice, the bot makes it whatever it does next.
     * Otherwise it is worth making only for an attack, and is marked for the turn policy to hold
     * until just before one (lastTurnBoost), as Full Moon is.
     */
    applyTurnCopy(ability, context, result) {
        result.known = true;
        const cards = (ability.targets || []).flatMap((target) =>
            target.selector.getAllLegalTargets(context)
        );
        const values = cards.map((card) => BotTurnCopy.value(this.player, card));
        const best = values.sort((a, b) => b.lasting + b.attack - (a.lasting + a.attack))[0];
        if (!best || best.lasting + best.attack <= 0) {
            result.wasted = true;
            return;
        }

        const forAttack = best.lasting <= abilityDice(ability, context) * this.weights().readyDie;
        result.extra += best.lasting + (forAttack ? best.attack : 0);
        this.lastTurnBoost = forAttack && best.attack > 0;
    }

    /**
     * What a conjuration that is in play only until the end of the turn does by coming into play
     * and being destroyed, on the board without it.
     * @param {Object} card - the conjuration, in archives
     * @returns {{value: number, exhausted: boolean}} exhausted: whether a target it has to
     *   choose is left to the bot's own units (Scrawler's Tag 1 with no opposing unit to
     *   exhaust), so that it exhausts itself
     */
    copyEffects(card) {
        const before = BoardModel.fromPlayer(this.player);
        const model = before.clone();
        const result = { extra: 0, flats: [] };
        let exhausted = false;
        const useful = (ability) => !this.emptyForCopy(ability, card);
        for (const ability of entersPlayAbilities(card).filter(useful)) {
            const read = this.applyTriggered(ability, card, model, result);
            exhausted =
                exhausted ||
                ((ability.targets || []).some(exhaustsOneOfItsChoice) && read.targets.length === 0);
        }

        for (const ability of destroyedAbilities(card).filter(useful)) {
            this.applyTriggered(ability, card, model, result);
        }

        const weights = this.weights();
        return {
            value: evaluate(model, weights) - evaluate(before, weights) + result.extra,
            exhausted
        };
    }

    /**
     * Whether a triggered ability of a copy gone at the end of the turn is known to do nothing
     * the bot keeps: its condition fails, it only acts on the copy itself, or it has a single
     * option to choose. Wishing Wing has all three: a status token on itself, only with a time
     * power die ready, and a draw of up to as many cards as it has tokens.
     */
    emptyForCopy(ability, card) {
        const { condition } = ability.properties;
        const context = ability.createContext(this.player);
        try {
            if (condition && !condition(context)) {
                return true;
            }

            const targets = ability.targets || [];
            if (
                targets.some(({ properties }) => {
                    const choices =
                        typeof properties.choices === 'function'
                            ? properties.choices(context)
                            : properties.choices;
                    return Array.isArray(choices) && choices.length <= 1;
                })
            ) {
                return true;
            }

            const gameActions = ability.gameAction || [];
            return (
                gameActions.length > 0 &&
                targets.length === 0 &&
                !ability.properties.then &&
                gameActions.every((gameAction) => {
                    readProperties(gameAction, context);
                    const on = [].concat(gameAction.target || []);
                    return on.length > 0 && on.every((c) => c === card);
                })
            );
        } catch (error) {
            // it reads the event that would trigger it: not known to do nothing
            return false;
        }
    }

    // whether an action attaches a conjured alteration with none left in the conjuration pile (Rin
    // Northfell's Ice Buff), or is a sequence of only those (Clashing Tempers)
    attachesNothing(gameAction, context) {
        if (gameAction instanceof SequentialAction) {
            readProperties(gameAction, context);
            const inner = gameAction.gameActions || [];
            return inner.length > 0 && inner.every((a) => this.attachesNothing(a, context));
        }

        if (gameAction.name !== 'attachConjuredAlteration') {
            return false;
        }

        readProperties(gameAction, context);
        return (
            !!gameAction.conjuredAlteration &&
            !this.player.archives.some((c) => c.id === gameAction.conjuredAlteration)
        );
    }

    payoffCosts() {
        return !!(this.player.profile && this.player.profile.payoffCosts);
    }

    // what the ability has done so far, to tell whether a further step adds anything
    standing(model, result) {
        return evaluate(model, this.weights()) + result.extra + (result.unknown ? UnknownScore : 0);
    }

    // a 'then' step not read; when a harmful choice paid for it, the whole ability is unknown
    unreadThen(result, gap) {
        unread(result, gap);
        if (result.paid) {
            result.unreadPayoff = true;
        }
    }

    /**
     * With thenSteps: a 'then' step read as the engine resolves it, as an ability of its own
     * (ThenAbility, so its targets have selectors) whose context follows the step before. It
     * follows when that step did something, or always with alwaysTriggers, and when its
     * condition holds. The event of the step before (preThenEvent) is stood in for by its
     * chosen card. The targets the step can choose are those legal now, not after the step
     * before: a unit it exhausted is not yet exhausted (Silence).
     */
    applyThen(then, context, model, result, depth) {
        if (depth > MaxThenDepth) {
            this.unreadThen(result, 'then chain too long');
            return;
        }

        let step = then;
        if (typeof then === 'function') {
            try {
                // the dice the step before chose, for a step that counts them (Surprise!)
                step = then(
                    this.opponentRerolls() ? diceContext(context, result.chosenDice) : context
                );
            } catch (error) {
                this.unreadThen(result, 'then step built from the step before');
                return;
            }
        }

        if (!step || (result.skipped && !step.alwaysTriggers)) {
            // a function may give no step (Meteor without a power die): known to do nothing
            return;
        }

        const ability = new ThenAbility(this.player.game, context.source, step);
        const thenContext = ability.createContext(context.player, context);
        const event = standInEvent(result.chosen, diceContext(context, result.chosenDice));
        thenContext.preThenEvent = event;
        thenContext.preThenEvents = [event];
        let condition;
        try {
            condition = ability.condition(thenContext);
        } catch (error) {
            this.unreadThen(result, 'then condition on the step before');
            return;
        }

        if (!condition) {
            return;
        }

        this.applyAbility(ability, model, result, thenContext, depth);
    }

    /**
     * A step of a 'then' chain: its game actions on players (a draw), and its targets. Only an
     * area effect's target can be read here, as the step's other targets have not been built
     * into ability targets with their selectors.
     */
    applyThenStep(step, context, model, result) {
        for (const gameAction of [].concat(step.gameAction || [])) {
            readProperties(gameAction, context);
            this.applyPlayerAction(gameAction, model, result, context);
        }

        const targets = step.target ? [step.target] : Object.values(step.targets || {});
        for (const target of targets) {
            if (!this.applyAreaTarget(target, context, model, result)) {
                unread(result, 'then step target (not an area effect)');
            }
        }
    }

    /**
     * An area effect (orderedAoE on the cards autoTarget gives): its game action applied to
     * each card, as it resolves on each in turn. Units it hits on the bot's own side count
     * against it.
     * @param {Object} properties - the target's properties
     * @returns {boolean} false when the target is not an area effect
     */
    applyAreaTarget(properties, context, model, result) {
        if (!isAreaTarget(properties)) {
            return false;
        }

        const area = [].concat(properties.gameAction).find((a) => a.name === 'OrderedAoE');
        let cards;
        try {
            cards = [].concat(properties.autoTarget(context) || []);
        } catch (error) {
            // a later step's targets may depend on the step before (Earthquake)
            unread(result, 'area targets depending on an earlier step');
            return true;
        }

        readProperties(area, context);
        const inner = area.gameAction;
        if (!inner) {
            unread(result, 'area effect with no game action');
            return true;
        }

        for (const card of cards) {
            readProperties(inner, context);
            this.applyCardAction(inner, card, context, model, result);
        }

        // nothing to hit: the effect is known to do nothing
        result.known = true;
        return true;
    }

    applyPlayerAction(gameAction, model, result, context) {
        if (gameAction instanceof PreventDamageAction) {
            this.applyPreventDamage(gameAction, model, result);
            return;
        }

        if (gameAction.name === 'summon' && this.playerTargets()) {
            this.applySummon(gameAction, model, result, context);
            return;
        }

        if (gameAction.name === 'summon') {
            // room on the battlefield in the model, after the ally whose ability this is takes
            // its space (a herder onto a battlefield with room for one gets no hatchling)
            const conjuration = this.conjuration(gameAction);
            if (conjuration && hasRoom(model.me, this.player)) {
                model.me.units.push(newUnit(conjuration, this.harm()));
                if (this.summonUses()) {
                    // as an ally's abilities count when it is played
                    this.applyConjurationAbilities(conjuration, model, result);
                }
            }

            result.known = true;
            return;
        }

        if (gameAction.name === 'draw' && typeof gameAction.amount === 'number') {
            const drawValue = this.player.profile && this.player.profile.drawValue;
            // a draw for the opponent (Hostage's Ransom: its owner draws) counts against the bot
            const targets = [].concat(gameAction.target || []);
            const opponentDraws =
                targets.length > 0 && targets.every((t) => t && t === this.player.opponent);
            const side = opponentDraws ? model.opponent : model.me;
            if (typeof drawValue === 'number') {
                // a card drawn mostly takes the place of one drawn next round, as a card kept
                // does (CardPlayed)
                result.extra += (opponentDraws ? -1 : 1) * gameAction.amount * drawValue;
            } else {
                side.hand += gameAction.amount;
            }

            result.known = true;
            return;
        }

        // a ready spell that discards itself to resolve (Keepsake): it leaves the spellboard,
        // and its 'then' steps follow
        if (gameAction.name === 'discard' && this.discardsOwnSpell(gameAction, context)) {
            model.me.spells.delete(context.source.name);
            result.known = true;
            return;
        }

        // with alterationActions: an alteration that discards itself (Hostage's Ransom, Stasis's
        // Unchain, Spark) takes its effects off its unit
        if (
            gameAction.name === 'discard' &&
            this.alterationActions() &&
            this.discardsOwnAlteration(gameAction, context)
        ) {
            const found = model.find(context.source.parent);
            if (found && found.unit) {
                this.removeAttachedEffects(context.source, found, model, result);
            }

            result.known = true;
            return;
        }

        // with fixedTargets: a game action aimed at given cards, not chosen (Blood Puppet's
        // Self Inflict deals its damage to itself), applied to each of them
        const cards = this.fixedTargets() || result.fixedTargets ? fixedCards(gameAction) : [];
        if (cards.length > 0) {
            for (const card of cards) {
                this.applyCardAction(gameAction, card, context, model, result);
            }

            return;
        }

        unread(result, `${actionName(gameAction)} (on a player)`);
    }

    // whether a discard is aimed only at the ability's own card, a ready spell on the bot's
    // spellboard with no other copy there
    discardsOwnSpell(gameAction, context) {
        const source = context && context.source;
        const targets = [].concat(gameAction.target || []);
        return (
            !!source &&
            source.type === CardType.ReadySpell &&
            source.location === 'spellboard' &&
            targets.length === 1 &&
            targets[0] === source &&
            this.player.spellboard.filter((c) => c.name === source.name).length === 1
        );
    }

    alterationActions() {
        return !!(this.player.profile && this.player.profile.alterationActions);
    }

    // whether a discard is aimed only at the ability's own card, an alteration on a unit or
    // phoenixborn
    discardsOwnAlteration(gameAction, context) {
        const source = context && context.source;
        const targets = [].concat(gameAction.target || []);
        return (
            !!source &&
            !!source.parent &&
            (source.parent.upgrades || []).includes(source) &&
            targets.length === 1 &&
            targets[0] === source
        );
    }

    /**
     * An alteration leaving its unit (with alterationActions): the effects it gives the unit
     * come off, as applyAttachedEffects puts them on. The unit stays exhausted only for an
     * exhaustion token or another effect; a flat bonus when the others it knows harmed the
     * bot's own unit, or helped an opposing one.
     */
    removeAttachedEffects(upgrade, found, model, result) {
        const unit = found.unit;
        const card = unit.card;
        const own = card.effects.filter((e) => e.context && e.context.source === upgrade);
        let other = 0;
        for (const effect of own) {
            const value = BotChoicePolicy.numericValue(effect);
            if (effect.type === 'modifyAttack' && value !== null) {
                unit.attack = Math.max(0, unit.attack - value);
            } else if (effect.type === 'modifyLife' && value !== null) {
                unit.life -= value;
            } else if (effect.type !== 'exhausted') {
                other += this.policy.attachedEffectWeight(effect);
            }
        }

        if (own.some((e) => e.type === 'exhausted')) {
            unit.exhausted =
                card.hasToken('exhaustion') ||
                card.hasToken('gravityFlux') ||
                card.effects.some((e) => e.type === 'exhausted' && !own.includes(e));
        }

        const mine = found.side === model.me;
        if (mine ? other < 0 : other > 0) {
            result.extra += EffectBonus;
            result.flats.push('attached effect removed');
        }
    }

    fixedTargets() {
        return !!(this.player.profile && this.player.profile.fixedTargets);
    }

    entersPlayAbilities() {
        return !!(this.player.profile && this.player.profile.entersPlayAbilities);
    }

    summonedAbilities() {
        return !!(this.player.profile && this.player.profile.summonedAbilities);
    }

    // what a summoned conjuration's abilities add, as an ally's do when it is played
    applyConjurationAbilities(conjuration, model, result) {
        if (this.summonedAbilities()) {
            this.applyEntersPlay(conjuration, model, result);
        } else {
            result.extra += this.allyAbilityValue(conjuration);
        }
    }

    /**
     * With entersPlayAbilities: an ally's abilities that trigger as it comes into play (Old
     * Salt's and Anchornaut's Throw 1) are read as any ability is, on a copy of the board with
     * the ally in play, so a Throw with nothing worth hitting adds nothing, and Old Salt's
     * damage to itself counts. One the model cannot read counts as an ability always has
     * (AllyAbilityValue). Its abilities in play and its keywords count as allyAbilityValue counts them.
     * With summonedAbilities the same goes for a conjuration as it is summoned.
     */
    applyEntersPlay(card, model, result) {
        const entersPlay = entersPlayAbilities(card);
        // its abilities in play and its keywords
        const kept = abilityCount(card);
        if (this.harm() && BotControllerHarm.isLiability(card)) {
            // its abilities are its drawbacks
            return;
        }

        result.extra += Math.min(kept, MaxAllyAbilities) * AllyAbilityValue;
        for (const ability of entersPlay) {
            this.applyTriggered(ability, card, model, result);
        }
    }

    // an ability that triggers as a unit comes into play or is destroyed, applied to the model if
    // it can all be read, or else counted as an ability always has (AllyAbilityValue)
    applyTriggered(ability, card, model, result) {
        const trial = model.clone();
        // fixedTargets: an action on the ally itself (Old Salt's damage token) is read
        const read = { known: false, unknown: false, extra: 0, gaps: [], flats: [], targets: [] };
        read.fixedTargets = true;
        try {
            this.withUnitCounted(card, () =>
                this.applyAbility(ability, trial, read, ability.createContext(this.player))
            );
        } catch (error) {
            read.unknown = true;
        }

        this.revertSwaps(read);
        if (read.known && !read.unknown && !read.unreadPayoff) {
            model.me = trial.me;
            model.opponent = trial.opponent;
            result.extra += read.extra;
            result.flats.push(...read.flats);
        } else {
            result.extra += AllyAbilityValue;
            result.flats.push('enters play ability (flat)');
        }

        return read;
    }

    // runs read with the player's countUnits counting the unit coming into play, which is only on
    // the model's board so far: Scrawler's Tag 1 counts the Scrawlers in play, itself included
    withUnitCounted(card, read) {
        const player = this.player;
        const own = Object.getOwnPropertyDescriptor(player, 'countUnits');
        const countUnits = player.countUnits;
        player.countUnits = (stub) => countUnits.call(player, stub) + (stub === card.id ? 1 : 0);
        try {
            return read();
        } finally {
            if (own) {
                Object.defineProperty(player, 'countUnits', own);
            } else {
                delete player.countUnits;
            }
        }
    }

    /**
     * With playerTargets: the summons an ally's abilities make as it comes into play (Blood
     * Puppeteer's Stitch puts a Blood Puppet onto its controller's battlefield).
     */
    applyEntersPlaySummons(card, model, result) {
        for (const ability of card.abilities.reactions) {
            if (!(ability.properties && ability.properties.entersPlay)) {
                continue;
            }

            const context = ability.createContext(this.player);
            for (const gameAction of ability.gameAction || []) {
                if (gameAction.name === 'summon') {
                    readProperties(gameAction, context);
                    this.applySummon(gameAction, model, result, context);
                }
            }
        }
    }

    // damage about to be applied (the event an interrupt answers, already counted by
    // applyPendingDamage) is taken off again
    applyPreventDamage(gameAction, model, result) {
        const event = gameAction.event;
        const found = event && event.name === 'onDamageApplied' && model.find(event.card);
        if (!found || typeof event.amount !== 'number') {
            unread(result, 'preventDamage (damage not on the board)');
            return;
        }

        const amount = gameAction.amount === 'all' ? event.amount : gameAction.amount;
        if (typeof amount !== 'number') {
            unread(result, 'preventDamage (amount not a number)');
            return;
        }

        heal(found, Math.min(amount, event.amount));
        result.known = true;
    }

    /**
     * With playerTargets: a summon onto the battlefield of the player the ability chose (its
     * player target, as context.target; SummonAction gives the opponent control when it is the
     * opponent), when that battlefield has room in the model.
     */
    applySummon(gameAction, model, result, context) {
        const opponent = this.player.opponent;
        const onOpponent = !!opponent && context.target === opponent;
        const side = onOpponent ? model.opponent : model.me;
        const owner = onOpponent ? opponent : this.player;
        const conjuration = this.conjuration(gameAction);
        result.known = true;
        if (!conjuration || !hasRoom(side, owner)) {
            return;
        }

        side.units.push(newUnit(conjuration, this.harm()));
        if (!onOpponent && this.summonUses()) {
            // as an ally's abilities count when it is played
            this.applyConjurationAbilities(conjuration, model, result);
        }
    }

    playerTargets() {
        return !!(this.player.profile && this.player.profile.playerTargets);
    }

    /**
     * With playerTargets: each choice of a player target (Summon Blood Puppet's "Opponent's" or
     * "Mine") tried on a copy of the board, as AbilityTargetPlayer resolves it (the first choice
     * is the opponent). Returns the best, as { choice, player, trial, extra }, or null when the
     * target cannot be read: a choice whose game actions the model does not follow.
     */
    bestPlayerChoice(target, context, model) {
        const opponent = this.player.opponent;
        const choices =
            typeof target.properties.choices === 'function'
                ? target.properties.choices(context)
                : target.choices;
        const options = target.properties.autoTarget
            ? [{ choice: null, player: target.properties.autoTarget(context) }]
            : choices.map((choice) => ({
                  choice,
                  player: choice === target.choices[0] ? opponent : this.player
              }));
        const weights = this.weights();
        const before = evaluate(model, weights);
        let best = null;
        for (const option of options) {
            if (!option.player || Array.isArray(option.player)) {
                return null;
            }

            const copy = context.copy();
            copy.targets[target.name] = option.player;
            if (target.name === 'target') {
                copy.target = option.player;
            }

            const trial = model.clone();
            const trialResult = { known: false, extra: 0, unread: [] };
            for (const gameAction of target.properties.gameAction) {
                if (gameAction.name !== 'summon') {
                    return null;
                }

                readProperties(gameAction, copy);
                this.applySummon(gameAction, trial, trialResult, copy);
            }

            const score = evaluate(trial, weights) - before + trialResult.extra;
            if (!best || score > best.score) {
                best = { ...option, trial, extra: trialResult.extra, score };
            }
        }

        return best;
    }

    /**
     * With lowerOwnDice: a die target that lowers the bot's own dice (Absorption), with the
     * dice the bot would choose (BotDicePromptStrategy.ownDiceToLower). Each die lowered costs
     * LoweredDie; the dice are kept for the 'then' step, which may count them.
     */
    applyLowerOwnDice(target, context, result) {
        const legal = target.selector.getAllLegalTargets(context);
        const count = Math.min(
            target.properties.numDice || 1,
            BotDicePromptStrategy.pendingDamage(context)
        );
        // the ability's dice cost is not paid yet: it will spend some of these dice, taken as
        // the power dice (the last in the order), as costs mostly need power dice (Absorption's
        // sympathy power die)
        const ability = context.ability;
        const costDice = ((ability && ability.cost) || [])
            .filter((cost) => typeof cost.getDiceReq === 'function')
            .reduce((sum, cost) => sum + diceCount(cost.getDiceReq(context)), 0);
        const pool = BotDicePromptStrategy.ownDiceToLower(legal, Infinity);
        const dice = pool.slice(0, Math.max(0, pool.length - costDice)).slice(0, count);
        result.chosenDice = dice;
        result.extra -= dice.length * LoweredDie;
        result.skipped = dice.length === 0;
        result.known = true;
    }

    /**
     * With rerollValue: a die target that re-rolls dice (Magnificence), as the bot's dice
     * prompt answers it: its own ready basic dice (BotDicePromptStrategy.diceToReroll), less
     * those a basic part of the ability's dice cost will spend, each worth rerollValue.
     */
    applyReroll(target, context, result) {
        const legal = target.selector.getAllLegalTargets(context);
        const basicCost = ((context.ability && context.ability.cost) || [])
            .filter((cost) => typeof cost.getDiceReq === 'function')
            .reduce(
                (sum, cost) =>
                    sum +
                    diceCount(
                        cost
                            .getDiceReq(context)
                            .filter((req) => !Array.isArray(req) && req.level === Level.Basic)
                    ),
                0
            );
        const count = Math.min(
            target.properties.numDice || 1,
            Math.max(0, BotDicePromptStrategy.diceToReroll(legal, this.player).length - basicCost)
        );
        result.extra += count * this.player.profile.rerollValue;
        result.skipped = count === 0;
        result.known = true;
    }

    opponentRerolls() {
        return !!(this.player.profile && this.player.profile.opponentRerolls);
    }

    /**
     * With opponentRerolls: a target that re-rolls the opponent's dice (Surprise!), with the dice
     * BotReroll chooses, as the bot's dice prompt then does. The re-roll of its own dice that
     * follows is worked out here too, as how many to choose depends on it, and added when the
     * 'then' step is read.
     */
    applyOpponentReroll(target, context, model, result) {
        const cost = ((context.ability && context.ability.cost) || [])
            .filter((c) => typeof c.getDiceReq === 'function')
            .flatMap((c) => c.getDiceReq(context));
        const ready = this.player.dice.filter((die) => !die.exhausted);
        const spent = Dice.matchDice(ready, cost, true);
        const choice = BotReroll.choose(
            this.player,
            target.selector.getAllLegalTargets(context),
            ready.filter((die) => !spent.includes(die)),
            target.properties.numDice,
            model
        );
        result.extra +=
            choice.value - BotReroll.tokensForgone(this.player, choice.dice.length, model);
        result.ownReroll = choice.ownValue;
        result.chosenDice = choice.dice;
        result.skipped = choice.dice.length === 0;
        result.known = true;
    }

    applyTarget(target, context, model, result) {
        const allActions = [].concat(target.properties.gameAction || []);
        const gameActions = allActions.filter((a) => !this.attachesNothing(a, context));
        if (allActions.length > 0 && gameActions.length === 0) {
            // the engine lets the ability be used all the same
            result.known = true;
            result.skipped = true;
            return;
        }

        const rerolls =
            this.opponentRerolls() &&
            target instanceof AbilityTargetDie &&
            gameActions.length > 0 &&
            gameActions.every((a) => a.name === 'rerollDice');
        if (rerolls && target.properties.owner === 'opponent') {
            this.applyOpponentReroll(target, context, model, result);
            return;
        }

        if (rerolls && target.properties.owner === 'self' && result.ownReroll !== undefined) {
            result.extra += result.ownReroll;
            result.known = true;
            return;
        }

        if (
            this.player.profile &&
            this.player.profile.rerollValue &&
            target instanceof AbilityTargetDie &&
            target.properties.owner !== 'opponent' &&
            gameActions.length > 0 &&
            gameActions.every((a) => a.name === 'rerollDice')
        ) {
            this.applyReroll(target, context, result);
            return;
        }

        if (
            this.player.profile &&
            this.player.profile.lowerOwnDice &&
            target instanceof AbilityTargetDie &&
            target.properties.owner === 'self' &&
            gameActions.length > 0 &&
            gameActions.every((a) => BotDicePromptStrategy.isLowering(a))
        ) {
            this.applyLowerOwnDice(target, context, result);
            return;
        }

        if (
            this.playerTargets() &&
            target instanceof AbilityTargetPlayer &&
            !target.properties.dependsOn
        ) {
            const best = this.bestPlayerChoice(target, context, model);
            if (best) {
                model.me = best.trial.me;
                model.opponent = best.trial.opponent;
                result.extra += best.extra;
                result.known = true;
                return;
            }
        }

        if (BotPairedTargets.isSecond(target)) {
            // counted with the first of the pair
            return;
        }

        if (BotPairedTargets.secondOf(target)) {
            this.applyPair(target, context, model, result);
            return;
        }

        // a target with no card selector chooses a player, a die or an option
        if (gameActions.length === 0 || target.properties.dependsOn || !target.selector) {
            unread(result, targetGap(target, gameActions));
            return;
        }

        if (this.areaEffects() && this.applyAreaTarget(target.properties, context, model, result)) {
            return;
        }

        if (this.resolveDice() && gameActions.every((a) => a.name === 'resolveDie')) {
            this.applyResolveDice(target, gameActions[0], context, model, result);
            return;
        }

        const legal = target.properties.autoTarget
            ? [].concat(target.properties.autoTarget(context) || [])
            : target.selector.getAllLegalTargets(context);
        const ranked = this.policy.rankTargets(
            gameActions,
            legal,
            context,
            target.name,
            this.statSwaps() ? modelStats(model) : null
        );
        const best = ranked[0];
        // a cost the following steps pay for counts as the policy's choice, the least harmful
        const paid = best && best.score < 0 && result.payFirst;
        if (paid) {
            result.paid = true;
        }

        if (!paid && (!best || best.score < 0)) {
            if (result.followedBy && best) {
                unread(result, 'harmful choice paying for a then step');
                return;
            }

            // nothing worth choosing: the ability does nothing useful
            result.known = true;
            result.skipped = true;
            return;
        }

        if (
            best.score === 0 &&
            this.statSwaps() &&
            this.policy.isStatSwap(gameActions, context, target.name, best.card)
        ) {
            // a swap that sets up nothing (a 2/2, or no damage to follow): known to do nothing
            result.known = true;
            result.skipped = true;
            return;
        }

        if (best.score === 0) {
            // the policy cannot tell what the actions do
            unread(result, `target the policy cannot rank (${actionNames(gameActions)})`);
            return;
        }

        result.chosen = best.card;
        if (result.targets) {
            result.targets.push(best.card);
        }
        const targetContext = this.policy.contextFor(context, target.name, best.card);
        for (const gameAction of gameActions) {
            readProperties(gameAction, targetContext);
            if (paid && this.payoffCosts()) {
                this.applyPaidCost(gameAction, best.card, targetContext, model, result);
            } else {
                this.applyCardAction(gameAction, best.card, targetContext, model, result);
            }
        }
    }

    /**
     * Two targets that share one effect (BotPairedTargets, Fork Lightning): the effect on the
     * card the policy would choose for each. It needs both, so with one worth choosing it does
     * nothing.
     */
    applyPair(first, context, model, result) {
        result.known = true;
        const hits = [];
        let chosen = context;
        for (const target of [first, BotPairedTargets.secondOf(first)]) {
            const best = this.policy.rankPairTarget(
                target,
                target.selector.getAllLegalTargets(chosen),
                chosen
            )[0];
            if (!best || best.score <= 0) {
                result.skipped = true;
                return;
            }

            hits.push({ target, card: best.card });
            chosen = this.policy.contextFor(chosen, target.name, best.card);
        }

        for (const { target, card } of hits) {
            if (result.targets) {
                result.targets.push(card);
            }

            const gameAction = BotPairedTargets.actionOn(target, chosen, card);
            this.applyCardAction(gameAction, card, chosen, model, result);
        }
    }

    /**
     * With payoffCosts: a harmful first step that pays for the 'then' steps, counted as a cost
     * they must outweigh. One the scorer cannot read costs a little; it is not a gain, as an
     * effect it cannot read otherwise is.
     */
    applyPaidCost(gameAction, card, context, model, result) {
        const name = gameAction.name;
        if (
            card.type === CardType.ReadySpell &&
            card.location === 'spellboard' &&
            BotAlterationLoss.DiscardingActions.includes(name)
        ) {
            // one of its own ready spells (Ethias Hollowbrook's Erase); another copy stays
            if (this.player.spellboard.filter((c) => c.name === card.name).length === 1) {
                model.me.spells.delete(card.name);
            } else {
                result.extra -= FocusValue;
            }

            result.known = true;
            return;
        }

        const unknown = result.unknown;
        this.applyCardAction(gameAction, card, context, model, result);
        if (result.unknown && !unknown) {
            result.unknown = false;
            result.extra -= UnknownScore;
            result.known = true;
        }
    }

    /**
     * With payoffCosts: an alteration discarded from its unit or phoenixborn, by what the unit
     * is without it. A harmful fleeting one (Regress) on the bot's own unit is gone at the end
     * of the round anyway, so losing it is worth only what it adds to an attack this round.
     */
    applyAlterationDiscard(upgrade, model, result) {
        const found = model.find(upgrade.parent);
        if (!found) {
            unread(result, 'discard of an alteration on a card not on the board');
            return;
        }

        result.known = true;
        const mine = found.side === model.me;
        const helped = this.policy.alterationDiscardEffect(upgrade) === 'help';
        const flat = mine === helped ? EffectBonus : -EffectBonus;
        if (!found.unit) {
            result.extra += flat;
            result.flats.push('alteration discarded from a phoenixborn');
            return;
        }

        const change = BotAlterationLoss.changeWithout(upgrade);
        if (mine && helped && this.fleetingAlterations() && isFleeting(upgrade)) {
            result.extra += this.fleetingAttackGain(found.unit.card, change.attack);
            return;
        }

        found.unit.attack = Math.max(0, found.unit.attack + change.attack);
        found.unit.life += change.life;
        if (change.readies) {
            found.unit.exhausted = false;
        }

        if (change.attack === 0 && change.life === 0 && !change.readies) {
            // no change the model has a number for
            result.extra += flat;
            result.flats.push('alteration discarded');
        }
    }

    applyCardAction(gameAction, card, context, model, result) {
        const die = this.attachedEffects() && this.policy.getAttachedDie(gameAction, context);
        if (die) {
            const onBoard = model.find(card);
            if (this.resolveDice() && onBoard && this.applyAttachedDie(die, onBoard)) {
                result.known = true;
                return;
            }

            // a die placed on a card (Scrap Hound's on a ready spell): what it powers is not
            // modelled
            result.extra += EffectBonus;
            result.flats.push('die attached');
            result.known = true;
            return;
        }

        if (this.policy.discardsAlteration([gameAction], card)) {
            this.applyAlterationDiscard(card, model, result);
            return;
        }

        if (
            BotStatusTokens.on(this.player) &&
            BotStatusTokens.places([gameAction]) &&
            ['play area', 'spellboard'].includes(card.location)
        ) {
            // with statusTokens: what the token does there; nothing, when no card has a use for
            // it, so the ability is kept for later in the round
            const value = BotStatusTokens.value(this.player, card) * (gameAction.amount || 1);
            result.extra += value;
            result.flats.push('status token');
            result.wasted = result.wasted || value === 0;
            result.known = true;
            return;
        }

        const recalled = BotChoicePolicy.recalledCards([gameAction], card, context);
        if (recalled) {
            // Recollect: cards chosen for their name, not drawn, so each a card in hand
            model.me.hand += recalled.length;
            result.known = true;
            return;
        }

        const found = model.find(card);
        if (!found) {
            unread(result, `${actionName(gameAction)} on a card not on the board`);
            return;
        }

        const amount = typeof gameAction.amount === 'number' ? gameAction.amount : null;
        const name = gameAction.name;
        if ((name === 'damage' || isToken(gameAction, 'damage')) && amount !== null) {
            const armor = name === 'damage' && found.unit ? found.unit.armor : 0;
            // a unit that prevents all damage (Turtle Guard exhausted, Glaciate) takes none
            const prevented =
                name === 'damage' && found.unit && found.unit.card
                    ? preventsAllDamage(found.unit.card)
                    : false;
            // wounds placed as tokens are not multiplied by Hunter's Mark, damage is
            const multiplier =
                name === 'damage' && found.unit && found.unit.card
                    ? damageMultiplier(found.unit.card)
                    : 1;
            const dealt = prevented ? 0 : Math.max(0, amount - armor) * multiplier;
            if (found.unit && result.overkill) {
                const lifeLeft = found.unit.life - found.unit.damage;
                if (lifeLeft > 0 && dealt > lifeLeft) {
                    result.overkill.push({ card: found.unit.card, dealt, lifeLeft });
                }
            }

            dealDamage(found, dealt);
        } else if (RemovingActions.includes(name) && found.unit) {
            found.side.units.splice(found.side.units.indexOf(found.unit), 1);
            if (DestroyingActions.includes(name)) {
                // destroyed, not just removed: death triggers answer it
                found.side.destroyed.push(found.unit);
            }
        } else if (name === 'exhaust' && found.unit) {
            found.unit.exhausted = true;
        } else if (['ready', 'unexhaust'].includes(name) && found.unit) {
            found.unit.exhausted = false;
        } else if (
            (name === 'heal' || (name === 'removeToken' && gameAction.type === 'damage')) &&
            amount !== null
        ) {
            heal(found, amount);
        } else if (['attach', 'attachConjuredAlteration'].includes(name) && found.unit) {
            this.applyAlteration(gameAction, found, model, context, result);
        } else if (
            name === 'applyLastingEffect' &&
            found.unit &&
            this.statSwaps() &&
            this.policy.isStatSwap([gameAction], context, null, card)
        ) {
            this.applySwap(found.unit, result);
        } else if (
            name === 'applyLastingEffect' &&
            found.unit &&
            found.side === model.me &&
            this.turnEffects() &&
            turnAttackBoost(gameAction) !== null
        ) {
            // with turnEffects: an attack boost for the turn (Full Moon) is worth what it adds
            // to the bot's attack this turn, nothing once its main action is spent
            this.lastTurnBoost = true;
            const gain = this.player.actions.main
                ? this.fleetingAttackGain(card, turnAttackBoost(gameAction))
                : 0;
            result.extra += gain;
            if (gain <= 0) {
                // nothing comes of it, so the use is not worth taking for fear of losing it
                result.wasted = true;
            }
        } else if (name === 'applyLastingEffect') {
            // the policy chose this card because the effect helps or harms it as wanted
            result.extra += EffectBonus;
            result.flats.push('lasting effect');
        } else {
            unread(result, `${actionName(gameAction)}${found.unit ? '' : ` on a ${card.type}`}`);
            return;
        }

        result.known = true;
    }

    statSwaps() {
        return !!(this.player.profile && this.player.profile.statSwaps);
    }

    /**
     * With statSwaps: a unit's attack and life swapped in the model for the rest of the turn
     * (Magnificence, Body Inversion), so the ability's later steps act on the swapped unit; it
     * is swapped back before the board is judged (revertSwaps).
     */
    applySwap(unit, result) {
        const swapped = BotChoicePolicy.swappedStats(unit.card, unit);
        if (!swapped) {
            unread(result, 'swap of a unit with X attack or life');
            return;
        }

        result.swaps = result.swaps || [];
        result.swaps.push({ unit, attack: unit.attack, life: unit.life });
        unit.attack = swapped.attack;
        unit.life = swapped.life;
    }

    // the swapped units back as they were at the end of the turn; one destroyed while swapped
    // (its damage reached its swapped life) stays destroyed
    revertSwaps(result) {
        for (const { unit, attack, life } of (result.swaps || []).reverse()) {
            const destroyed = unit.damage >= unit.life;
            unit.attack = attack;
            unit.life = life;
            if (destroyed) {
                unit.damage = Math.max(unit.damage, life);
            }
        }
    }

    focusAbilities() {
        return !!(this.player.profile && this.player.profile.focusAbilities);
    }

    turnEffects() {
        return !!(this.player.profile && this.player.profile.turnEffects);
    }

    fleetingAlterations() {
        return !!(this.player.profile && this.player.profile.fleetingAlterations);
    }

    isMine(card) {
        return !!card && card.controller === this.player;
    }

    /**
     * With fleetingAlterations: what a fleeting alteration (Massive Growth, discarded at the end
     * of the round) adds to the bot's best attack this round, on the evaluation's scale
     * (attackWeight, as BotTurnPolicy.attackBefore weighs an attack). Only its attack counts:
     * its life is gone at the end of the round with the damage the unit took still on it, so a
     * unit it kept alive in a fight dies then all the same, as in nosuchmethod's game (a 2/2
     * Mind Fog Owl given +4/+4 to attack a 3/1 Void Phantom it would have killed anyway,
     * destroyed when the alteration was discarded). Nothing for a unit that cannot attack.
     * @param {Object} card - the bot's unit the alteration goes on
     * @param {number} attack - the alteration's change to its attack
     */
    fleetingAttackGain(card, attack) {
        return attackGain(this.player, card, attack);
    }

    // an alteration's printed changes (+2, -1) to the unit's attack and life
    applyAlteration(gameAction, found, model, context, result) {
        const unit = found.unit;
        const upgrade = this.policy.getAttachedCard(gameAction, context);
        const data = upgrade && upgrade.cardData;
        const attack = data && statChange(data.attack);
        const life = data && statChange(data.life);
        if (attack === null && life === null && this.attachedEffects()) {
            this.applyAttachedEffects(upgrade, found, model, result);
            return;
        }

        if (attack === null && life === null) {
            result.extra += EffectBonus;
            result.flats.push('alteration with no stat change');
            return;
        }

        if (this.fleetingAlterations() && isFleeting(upgrade) && this.isMine(unit.card)) {
            // with fleetingAlterations: gone at the end of the round, the change is worth only
            // what it adds to an attack this round
            result.extra += this.fleetingAttackGain(unit.card, attack || 0);
            return;
        }

        unit.attack = Math.max(0, unit.attack + (attack || 0));
        unit.life += life || 0;
    }
}

/**
 * What a 'then' step reads of the event the step before it resolved: its card (the chosen
 * target), as the card and the copy kept of it (clone) before it changed.
 */
// the context of a step before that chose dice, as the 'then' step reads it (Absorption counts
// context.target)
function diceContext(context, dice) {
    if (!dice) {
        return context;
    }

    const copy = context.copy();
    copy.targets.target = dice;
    copy.target = dice;
    return copy;
}

// a card that discards itself at the end of the round (Card.fleeting)
function isFleeting(card) {
    const abilities = (card && card.abilities && card.abilities.reactions) || [];
    return abilities.some(
        (a) => a.title === 'Fleeting' || (a.properties && a.properties.title === 'Fleeting')
    );
}

function standInEvent(card, context) {
    return { card, cards: card ? [card] : [], clone: card, context };
}

// a part of the ability the scorer could not read
function unread(result, gap) {
    result.unknown = true;
    result.gaps.push(gap);
}

function targetGap(target, gameActions) {
    if (gameActions.length === 0) {
        return 'target with no game action';
    }

    if (target.properties.dependsOn) {
        return 'target depending on another target';
    }

    // AbilityTargetPlayer, AbilityTargetDie, AbilityTargetSelect...
    const kind = target.constructor.name.replace('AbilityTarget', '').toLowerCase();
    return `${kind || 'non-card'} target (${actionNames(gameActions)})`;
}

function actionNames(gameActions) {
    return gameActions.map(actionName).join(', ');
}

// a game action's name, or its class's when it has none (sequential, conditional...)
function actionName(gameAction) {
    return gameAction.name || gameAction.constructor.name;
}

function coverageKind(action, context) {
    if (context) {
        return 'reaction';
    }

    if (action instanceof PlayAllyAction) {
        return 'ally';
    }

    return action instanceof PlayReadySpellAction ? 'ready spell' : 'ability';
}

function recordCoverage(action, context, result) {
    if (!BotCoverage.isActive()) {
        return;
    }

    const gaps = [...result.gaps];
    if (!result.known && gaps.length === 0) {
        gaps.push('nothing to read');
    }

    let outcome = 'read';
    if (!result.known) {
        outcome = 'unread';
    } else if (gaps.length > 0) {
        outcome = 'partly';
    } else if (result.flats.length > 0) {
        outcome = 'flat';
    }

    BotCoverage.record({
        card: context ? context.source : action.card,
        kind: coverageKind(action, context),
        outcome,
        gaps: gaps.concat(result.flats.map((flat) => `${flat} (flat bonus)`))
    });
}

function recordError(action, context = null) {
    BotCoverage.record({
        card: context ? context.source : action && action.card,
        kind: coverageKind(action, context),
        outcome: 'unread',
        gaps: ['error while scoring']
    });
}

/**
 * The steps of a 'then' chain (objects only: a step built by a function depends on how the
 * step before resolved), when one of them is an area effect; otherwise none, and the chain
 * is left unread.
 */
function areaThenSteps(then, afterArea) {
    const steps = [];
    while (then && typeof then === 'object') {
        steps.push(then);
        then = then.then;
    }

    const area =
        afterArea ||
        steps.some((step) =>
            [step.target, ...Object.values(step.targets || {})].some(isAreaTarget)
        );
    return area ? steps : [];
}

// a target that applies its game action to every card autoTarget gives, one after another
function isAreaTarget(properties) {
    return (
        !!properties &&
        typeof properties.autoTarget === 'function' &&
        [].concat(properties.gameAction || []).some((a) => a.name === 'OrderedAoE')
    );
}

/**
 * Sets a game action's properties for this context. The engine resets an ability's game
 * actions to their defaults when it checks the ability can be used, and sets them again only
 * as it resolves, so until then amount, conjuration and the rest read as their defaults.
 */
function readProperties(gameAction, context) {
    try {
        gameAction.update(context);
    } catch (error) {
        logger.warn(`Bot could not read the properties of ${gameAction.name}: ${error}`);
    }
}

// an interrupt to damage being applied is judged against the board with that damage on it
function applyPendingDamage(event, model) {
    if (!event || event.name !== 'onDamageApplied' || !(event.amount > 0)) {
        return;
    }

    const found = model.find(event.card);
    if (found) {
        dealDamage(found, event.amount);
    }
}

// a point for each of a unit's abilities, up to MaxAllyAbilities: those it has in play and
// the keywords it has (abilityCount: not the abilities every unit is given to carry out
// keywords, which once gave nearly every unit the full 2), and those that trigger as it comes
// into play
function allyAbilityValue(card) {
    const count = abilityCount(card) + entersPlayAbilities(card).length;
    return Math.min(count, MaxAllyAbilities) * AllyAbilityValue;
}

function entersPlayAbilities(card) {
    return card.abilities.reactions.filter(
        (ability) => ability.properties && ability.properties.entersPlay
    );
}

function destroyedAbilities(card) {
    return card.abilities.reactions.filter(
        (ability) => ability.properties && ability.properties.destroyed
    );
}

// a target that has to be chosen, for the card chosen to be exhausted
function exhaustsOneOfItsChoice(target) {
    return (
        !target.properties.optional &&
        [].concat(target.properties.gameAction || []).some((action) => action.name === 'exhaust')
    );
}

// whether using the action exhausts a card on the spellboard: a use that is lost if not taken
// this round
function expires(action) {
    return (
        action.card &&
        action.card.location === 'spellboard' &&
        (action.cost || []).some((cost) => cost.isExhaust)
    );
}

// the dice an ability's costs ask for
function abilityDice(ability, context) {
    return (ability.cost || [])
        .filter((cost) => typeof cost.getDiceReq === 'function')
        .reduce((sum, cost) => sum + diceCount(cost.getDiceReq(context)), 0);
}

function diceCount(diceReq) {
    return diceReq.reduce(
        (sum, req) => sum + (Array.isArray(req) ? req[0].count : req.count || 0),
        0
    );
}

// the cards a game action is aimed at when they are given, not chosen: its targets once read,
// when they are all units (a player action's targets are players)
function fixedCards(gameAction) {
    const targets = [].concat(gameAction.target || []);
    return targets.length > 0 && targets.every((t) => t && BattlefieldTypes.includes(t.type))
        ? targets
        : [];
}

// whether a side of the model has room on its battlefield for another unit
function hasRoom(side, player) {
    if (!player.phoenixborn) {
        return false;
    }

    const alive = side.units.filter((u) => u.damage < u.life).length;
    return alive < player.phoenixborn.battlefield;
}

function newUnit(card, harm = false) {
    return {
        card,
        attack: card.attack || 0,
        life: card.life || 0,
        damage: 0,
        armor: card.armor || 0,
        exhausted: false,
        dice: diceCost(card),
        abilities: abilityCount(card),
        ...(harm ? BotControllerHarm.unitFields(card) : {})
    };
}

function isToken(gameAction, type) {
    return gameAction.name === 'addToken' && gameAction.type === type;
}

// a unit's attack, life and damage as the model has them, for the policy's target ranking
function modelStats(model) {
    return (card) => {
        const found = model.find(card);
        return found && found.unit
            ? { attack: found.unit.attack, life: found.unit.life, damage: found.unit.damage }
            : null;
    };
}

function dealDamage(found, amount) {
    if (found.pb) {
        found.side.pbLife -= amount;
    } else {
        found.unit.damage += amount;
    }
}

function heal(found, amount) {
    if (found.pb) {
        const pb = found.side.pb;
        found.side.pbLife = Math.min(pb.life, found.side.pbLife + amount);
    } else {
        found.unit.damage = Math.max(0, found.unit.damage - amount);
    }
}

// '+2' gives 2, '-1' gives -1; anything else (a printed number, X) is no change we can read
function statChange(printed) {
    const match = /^\s*([+-])\s*(\d+)\s*$/.exec(String(printed === undefined ? '' : printed));
    if (!match) {
        return null;
    }

    return (match[1] === '-' ? -1 : 1) * parseInt(match[2], 10);
}

module.exports = BotActionScorer;
module.exports.UnknownScore = UnknownScore;
