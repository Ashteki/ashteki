const logger = require('../../log');
const { BattlefieldTypes, Magic } = require('../../constants');
const Die = require('../Die');
const SequentialForEachAction = require('../GameActions/SequentialForEachAction');
const { damageMultiplier, preventsAllDamage, preventsOnce } = require('./BotCombat');
const BotControllerHarm = require('./BotControllerHarm');
const BotAlterationLoss = require('./BotAlterationLoss');
const BotFocus = require('./BotFocus');
const BotTurnCopy = require('./BotTurnCopy');
const BotLeavingUnits = require('./BotLeavingUnits');
const BotPairedTargets = require('./BotPairedTargets');
const BotStatusTokens = require('./BotStatusTokens');
const { attackGain, turnAttackBoost } = require('./BotAttackGain');

// Decides between the options a prompt offers the bot. The controller (BotController) works
// out what the options are; this class only ranks them.

const HarmfulActions = [
    'chosenDestroy',
    'chosenReturn',
    'damage',
    'destroy',
    'detachDie',
    'discard',
    'discard-expose',
    'exhaust',
    'exhaustDie',
    'moveToBottom',
    'purge',
    'returnToDeck',
    'returnToHand'
];
const HelpfulActions = ['heal', 'ready', 'readyDie', 'unexhaust'];
const HarmfulTokens = ['damage', 'exhaustion'];
// lasting effects: these help the card they are applied to, or harm it; the modify effects
// depend on the sign of their value
const HelpfulEffects = [
    'addKeyword',
    'canGuard',
    'cannotBeAbilityTarget',
    'cannotBeAttackTarget',
    'cannotBeDicePowerTarget',
    'cannotBeReactionTarget',
    'cannotBeSpellTarget',
    'gainAbility',
    'preventAllDamage',
    'preventDamage',
    'quickStrike'
];
// what harming a ready opposing unit adds over an exhausted one: less than a point of value,
// so it only breaks ties
const ReadyTargetBonus = 0.5;
// with turnCopies: what harm or help to one of the bot's units gone at the end of the turn is
// worth, less than to any other unit
const CopyScore = 0.01;
// with leavingUnits: harming an exhausted unit that leaves play this round, which does nothing:
// below any other target, but not refused, as a target may have to be chosen
const SpentTargetScore = 0.5;
const HarmfulEffects = ['abilityRestrictions', 'blank', 'bound', 'exhausted', 'feeble'];
const ModifyEffects = ['modifyAttack', 'modifyLife', 'modifyRecover'];
// with attachedEffects: more effects an alteration may give its unit, and how much each counts
// for or against the unit; a unit kept exhausted outweighs a small help on the same card
// (Hostage: exhausted, and cannot be attacked). preventGuard helps its unit, whose attacks
// cannot be guarded against, and outweighs cannotBeGuarded on the same card (Pride), as the
// unit's controller chooses its attacks
const AttachedEffectWeights = {
    exhausted: -3,
    cannotBeGuarded: -1,
    preventBlock: -1,
    preventGuard: 2
};
// with attachedEffects: card text that makes an alteration harm its unit
const HarmfulAlterationText = [/cannot attack/i, /destroy this unit/i];

class BotChoicePolicy {
    constructor(player) {
        this.player = player;
    }

    /**
     * Picks a button from a menu prompt.
     * @param {Object[]} buttons - the prompt's buttons that are not disabled
     * @returns {Object} the button to press
     */
    chooseButton(buttons) {
        const preferred = buttons.filter((b) => !['cancel', 'done'].includes(b.arg));
        return preferred[0] || buttons[0];
    }

    /**
     * Picks how many extra cards to draw (ChosenDrawPrompt): as many as allowed, since cards
     * not drawn may cost damage.
     * @param {Object[]} buttons - one per number of cards, 0 first
     */
    chooseDrawCount(buttons) {
        return buttons[buttons.length - 1];
    }

    /**
     * Scores cards for a card selection prompt. Positive scores are worth selecting; the
     * controller still selects lower-scored cards when the prompt needs more.
     * @param {Object} prompt - the SelectCardPrompt
     * @param {Object[]} cards - the cards that can be selected
     * @returns {{card: Object, score: number}[]} highest score first
     */
    rankCards(prompt, cards) {
        return this.rankTargets(this.getActions(prompt), cards, prompt.context);
    }

    /**
     * Scores cards as targets of game actions, as rankCards does.
     * @param {Object[]} actions - the game actions the chosen cards will get
     * @param {Object[]} cards
     * @param {Object} [context] - the ability context, to work out lasting effects
     * @param {string} [targetName] - the ability target being chosen; a lasting effect is then
     *   worked out with each card as that target, as its properties may depend on it
     * @param {Function} [stats] - with statSwaps, a unit's attack, life and damage as the
     *   action scorer's board model has them after the ability's earlier steps (a swap, a first
     *   point of damage); null, or not given, for the card's own
     */
    rankTargets(actions, cards, context, targetName, stats = null) {
        const removedTokens = actions
            .filter((action) => action.name === 'removeToken')
            .map((action) => action.type);
        const fixedEffect = actions.some((a) => a.name === 'applyLastingEffect')
            ? null
            : this.getEffect(actions, context);
        const damage = this.damageAmount(actions, context);
        const hits = damage ? 1 + this.followUpHits(actions, context, targetName) : 0;
        const statsOf = (card) => (this.statSwaps() && stats && stats(card)) || card;
        // with focusAbilities: Resonance goes on a spell its extra focus does something for
        const focusing =
            this.focusAbilities() && context && BotFocus.focusesAnother(context.source);
        // with turnCopies: Duplicate copies the unit whose copy does most this turn
        const copying =
            BotTurnCopy.on(this.player) &&
            actions.length === 0 &&
            context &&
            BotTurnCopy.isCopier(context.source);
        // with statusTokens: a status token goes where it does something, not on the biggest card
        const placing = BotStatusTokens.on(this.player) && BotStatusTokens.places(actions);
        return cards
            .map((card) => {
                if (placing) {
                    return { card, score: BotStatusTokens.score(this.player, card) };
                }

                if (copying) {
                    const { lasting, attack } = BotTurnCopy.value(this.player, card);
                    return { card, score: lasting + attack };
                }

                if (focusing) {
                    return { card, score: BotFocus.hasFocusAbility(card) ? 1 : -1 };
                }

                if (this.discardsAlteration(actions, card)) {
                    return { card, score: this.scoreAlterationDiscard(card) };
                }

                const boost = this.turnBoostOn(actions, context, targetName, card);
                if (boost !== null) {
                    // with turnEffects: an attack boost for the turn goes on the unit it adds most
                    // to an attack this turn
                    return { card, score: attackGain(this.player, card, boost) };
                }

                if (this.statSwaps() && this.isStatSwap(actions, context, targetName, card)) {
                    return { card, score: this.scoreSwap(card, context, statsOf(card)) };
                }

                const cardContext = this.contextFor(context, targetName, card);
                const recalled = recalledCards(actions, card, cardContext);
                if (recalled) {
                    // Recollect: the spell with the most copies to take back, none without any
                    const mine = recalled.filter((c) => c.owner === this.player).length;
                    return { card, score: mine > 0 ? 10 + mine : -1 };
                }

                const effect = returnsFromPile(actions, card, cardContext)
                    ? 'help'
                    : fixedEffect || this.getEffect(actions, cardContext);
                if (effect === 'harm' && this.isSpentTarget(card)) {
                    return { card, score: SpentTargetScore };
                }

                if (
                    effect &&
                    card.controller === this.player &&
                    BotTurnCopy.on(this.player) &&
                    BotTurnCopy.isCopy(card)
                ) {
                    // gone at the end of the turn: the first to take harm that has to go on one
                    // of the bot's own units (a second Scrawler's Tag 1), the last to be helped
                    return { card, score: effect === 'harm' ? -CopyScore : CopyScore };
                }

                let score = this.scoreCard(card, effect, removedTokens);
                if (score > 0 && damage && this.destroys(damage, statsOf(card), hits, card)) {
                    // damage that destroys a unit beats more damage on a bigger one, also when
                    // the ability's further hits, at targets the bot chooses, finish it
                    score += 20;
                }

                return { card, score };
            })
            .sort((a, b) => b.score - a.score);
    }

    /**
     * Scores cards for either target of a pair that shares one effect (BotPairedTargets), by
     * what the effect does to each; one it leaves out scores 0.
     */
    rankPairTarget(target, cards, context) {
        return cards
            .map((card) => {
                const action = BotPairedTargets.actionOn(
                    target,
                    this.contextFor(context, target.name, card),
                    card
                );
                return action
                    ? this.rankTargets([action], [card], context, target.name)[0]
                    : { card, score: 0 };
            })
            .sort((a, b) => b.score - a.score);
    }

    // with leavingUnits: an opposing unit that is exhausted and leaves play this round
    isSpentTarget(card) {
        return (
            BotLeavingUnits.on(this.player) &&
            card.controller !== this.player &&
            BattlefieldTypes.includes(card.type) &&
            BotLeavingUnits.isSpent(card)
        );
    }

    payoffCosts() {
        return !!(this.player.profile && this.player.profile.payoffCosts);
    }

    // with payoffCosts: whether the actions take an alteration off its unit or phoenixborn
    discardsAlteration(actions, card) {
        return (
            this.payoffCosts() &&
            actions.length > 0 &&
            actions.every((a) => BotAlterationLoss.DiscardingActions.includes(a.name)) &&
            BotAlterationLoss.isAttached(card)
        );
    }

    /**
     * What an alteration leaving play does for its unit or phoenixborn: 'help' when it harmed it
     * (Regress), 'harm' when it helped it (Ice Buff) or the bot cannot tell.
     */
    alterationDiscardEffect(upgrade) {
        if (BotAlterationLoss.onUnit(upgrade)) {
            const change = BotAlterationLoss.valueWithout(upgrade, (e) =>
                this.attachedEffectWeight(e)
            );
            if (change !== 0) {
                return change > 0 ? 'help' : 'harm';
            }
        }

        return this.classifyAlteration(upgrade) === 'harm' ? 'help' : 'harm';
    }

    /**
     * With payoffCosts: an alteration to discard, judged by the unit it is on, not as a card of
     * its controller's: the bot is glad to lose a harmful one (Regress) from its own unit, and
     * gives up the helpful one its unit misses least when it has to.
     */
    scoreAlterationDiscard(upgrade) {
        const wanted =
            (upgrade.parent.controller === this.player) ===
            (this.alterationDiscardEffect(upgrade) === 'help');
        const size = BotAlterationLoss.onUnit(upgrade)
            ? Math.abs(BotAlterationLoss.valueWithout(upgrade, (e) => this.attachedEffectWeight(e)))
            : 0;
        return wanted ? 10 + size : -10 - size;
    }

    // the damage a dealDamage action (named 'damage') deals, when it is a fixed number; read
    // from its properties for the context when it has one, as an amount worked out from the
    // context (Keepsake's status tokens) is only set on the action when it resolves
    damageAmount(actions, context) {
        const deal = actions.find((a) => a.name === 'damage');
        if (!deal) {
            return 0;
        }

        if (context && typeof deal.propertyFactory === 'function') {
            try {
                const amount = (deal.propertyFactory(context) || {}).amount;
                if (typeof amount === 'number') {
                    return amount;
                }
            } catch (error) {
                // the properties depend on more than the context holds: use the amount as set
            }
        }

        return typeof deal.amount === 'number' ? deal.amount : 0;
    }

    /**
     * @param {number} damage - the damage each hit deals
     * @param {Object} stats - the unit's life and damage (the card, or the scorer's model of it)
     * @param {number} [hits] - the hits it can take, armor preventing damage from each, and an
     *   astral die on the card 1 damage once, and none destroyed if it prevents all damage;
     *   what is left is doubled on a unit with Hunter's Mark
     * @param {Object} [card] - the card, when stats are the model's
     */
    destroys(damage, stats, hits = 1, card = stats) {
        if (stats.life === undefined || stats.damage === undefined || preventsAllDamage(card)) {
            return false;
        }

        const dealt = Math.max(0, damage - (card.armor || 0)) * hits - preventsOnce(card);
        return dealt * damageMultiplier(card) >= stats.life - stats.damage;
    }

    statSwaps() {
        return !!(this.player.profile && this.player.profile.statSwaps);
    }

    focusAbilities() {
        return !!(this.player.profile && this.player.profile.focusAbilities);
    }

    /**
     * With turnEffects: the attack an attack boost for the turn (Full Moon, Strengthen) gives
     * the bot's own unit as its target, or null when the actions are no such boost or the card
     * is not the bot's unit.
     */
    turnBoostOn(actions, context, targetName, card) {
        if (
            !(this.player.profile && this.player.profile.turnEffects) ||
            !context ||
            card.controller !== this.player ||
            !BattlefieldTypes.includes(card.type)
        ) {
            return null;
        }

        const lasting = actions.find((a) => a.name === 'applyLastingEffect');
        if (!lasting) {
            return null;
        }

        try {
            lasting.update(this.contextFor(context, targetName || 'target', card));
        } catch (error) {
            return null;
        }

        return turnAttackBoost(lasting);
    }

    /**
     * Whether the actions swap the card's attack and life for the turn (Magnificence, Body
     * Inversion, Umbral Acrobat's Invert): a lasting effect that sets both.
     */
    isStatSwap(actions, context, targetName, card) {
        const lasting = actions.find((a) => a.name === 'applyLastingEffect');
        if (!lasting || !context || !BattlefieldTypes.includes(card.type)) {
            return false;
        }

        try {
            lasting.update(this.contextFor(context, targetName || 'target', card));
        } catch (error) {
            return false;
        }

        const types = [].concat(lasting.effect || []).map((e) => e && e.effect && e.effect.type);
        return types.includes('setAttack') && types.includes('setLife');
    }

    /**
     * What swapping a unit's attack and life for the turn is worth, as a target score: the swap
     * itself changes nothing that lasts, so it is worth what it sets up before the turn ends.
     * An opposing unit is destroyed if its new life is no more than its damage, or no more than
     * its damage and the damage the ability deals after the swap (Magnificence's two points);
     * one of the bot's own units hits harder, if its attack rises and it can still attack this
     * turn. A swap that sets up nothing scores 0, so an optional one is left; one that destroys
     * the bot's own unit is avoided.
     * @param {Object} stats - the unit's attack, life and damage (the card, or the model's)
     */
    scoreSwap(card, context, stats) {
        const swapped = swappedStats(card, stats);
        if (!swapped) {
            return 0;
        }

        const left = swapped.life - stats.damage;
        const value = stats.attack + Math.max(0, stats.life - stats.damage);
        if (card.controller !== this.player) {
            const later = this.laterDamage(context);
            if (left <= 0 || (swapped.life < stats.life && left <= later)) {
                return 20 + value;
            }

            return swapped.life > stats.life ? -1 : 0;
        }

        if (left <= 0) {
            return -10 - value;
        }

        const gain = swapped.attack - stats.attack;
        const canAttack =
            card.isAttacker ||
            (!card.exhausted && !!this.player.actions && this.player.actions.main);
        return gain > 0 && canAttack ? gain : gain < 0 ? -1 : 0;
    }

    /**
     * The damage the ability deals to opposing units in its 'then' steps after this one, at
     * targets the bot chooses (Magnificence's two points after its swap). Steps built from the
     * step before (functions) are not counted.
     */
    laterDamage(context) {
        let total = 0;
        let step = context && context.ability && context.ability.properties.then;
        for (let depth = 0; step && typeof step === 'object' && depth < 10; depth++) {
            const targets = step.target ? [step.target] : Object.values(step.targets || {});
            for (const target of targets) {
                if (target.controller === 'self') {
                    continue;
                }

                total += this.damageAmount([].concat(target.gameAction || []), context);
            }

            step = step.then;
        }

        return total;
    }

    /**
     * The further hits of the same damage the ability deals after this one, each at a target
     * the bot chooses: the repeats left of a sequentialForEach whose damage is being chosen for
     * (SequentialForEachAction sets the context's repeatsLeft), or, for an ability target,
     * those of a sequentialForEach of chosen damage in its 'then' step (Reverberate: 1 damage,
     * then 1 for each other copy in the discard pile).
     */
    followUpHits(actions, context, targetName) {
        const deal = actions.find((a) => a.name === 'damage');
        if (!targetName && context && typeof context.repeatsLeft === 'number') {
            return context.repeatsLeft;
        }

        const then = targetName && context && context.ability && context.ability.properties.then;
        if (!then || typeof then !== 'object') {
            return 0;
        }

        let hits = 0;
        for (const action of [].concat(then.gameAction || [])) {
            if (!(action instanceof SequentialForEachAction)) {
                continue;
            }

            action.update(context);
            const inner = action.action;
            if (inner && typeof inner.update === 'function') {
                inner.update(context);
            }

            if (
                inner &&
                inner.name === 'damage' &&
                inner.promptForSelect &&
                inner.amount === deal.amount &&
                typeof action.num === 'number'
            ) {
                hits += action.num;
            }
        }

        return hits;
    }

    contextFor(context, targetName, card) {
        if (!context || !targetName) {
            return context;
        }

        const copy = context.copy();
        copy.targets[targetName] = card;
        if (targetName === 'target') {
            copy.target = card;
        }

        return copy;
    }

    scoreCard(card, effect, removedTokens) {
        if (effect === 'neutral') {
            return 0;
        }

        // with controllerHarm, a unit that costs its controller (BotControllerHarm) is one to
        // help on the opposing side and be rid of on the bot's own
        const liability = BotControllerHarm.on(this.player) && BotControllerHarm.isLiability(card);
        const mine = (card.controller === this.player) !== liability;
        const wanted = effect === 'harm' ? !mine : mine;
        if (!wanted) {
            return -10 - this.cardValue(card);
        }

        // removing tokens from a card that has none does nothing
        if (removedTokens.length > 0 && !removedTokens.some((type) => card.tokens?.[type])) {
            return 1;
        }

        // between units of the same value, harm the one still ready: it can block or attack
        // this round (Durah's game 4: Reverberate killed an exhausted Stellar Oracle, not the
        // ready one beside it)
        const ready =
            effect === 'harm' && BattlefieldTypes.includes(card.type) && !card.exhausted
                ? ReadyTargetBonus
                : 0;
        return 10 + this.cardValue(card) + ready;
    }

    cardValue(card) {
        return (card.attack || 0) + (card.life || 0);
    }

    getActions(prompt) {
        const props = prompt.properties || {};
        return [].concat(props.gameAction || [], props.originAction || []);
    }

    /**
     * Works out whether the actions are good or bad for the cards chosen.
     * @returns {'harm'|'help'|'neutral'}
     */
    getEffect(actions, context) {
        const effects = new Set(actions.map((a) => this.classifyAction(a, context)));
        effects.delete('neutral');
        return effects.size === 1 ? [...effects][0] : 'neutral';
    }

    classifyAction(action, context) {
        if (HarmfulActions.includes(action.name)) {
            return 'harm';
        }

        if (HelpfulActions.includes(action.name)) {
            return 'help';
        }

        if (action.name === 'addToken') {
            return HarmfulTokens.includes(action.type) ? 'harm' : 'help';
        }

        if (action.name === 'removeToken') {
            return HarmfulTokens.includes(action.type) ? 'help' : 'harm';
        }

        if (action.name === 'applyLastingEffect' && context) {
            return this.classifyLastingEffect(action, context);
        }

        const die = this.getAttachedDie(action, context);
        if (die) {
            // a charm die lowers the unit's attack; the others help it (divine +1 attack, astral
            // prevents damage, artifice and the rest are there to be spent)
            return die.magic === Magic.Charm ? 'harm' : 'help';
        }

        if (['attach', 'attachConjuredAlteration'].includes(action.name) && context) {
            return this.classifyAlteration(this.getAttachedCard(action, context));
        }

        return 'neutral';
    }

    /**
     * The die an attach action (AttachDieAction, also named attach) will attach: a die power's
     * own die, or the die the action names.
     */
    getAttachedDie(action, context) {
        if (action.name !== 'attach') {
            return null;
        }

        if (this.attachedEffectsOn() && context) {
            // the die may be set by the action's properties (Scrap Hound)
            try {
                action.update(context);
            } catch (error) {
                return null;
            }
        }

        if (action.upgradeDie instanceof Die) {
            return action.upgradeDie;
        }

        return context && context.source instanceof Die ? context.source : null;
    }

    /**
     * The alteration an attach action will attach; none for a die.
     */
    getAttachedCard(action, context) {
        try {
            action.update(context);
        } catch (error) {
            logger.warn(
                `Bot could not work out the attachment of ${context.source.name}: ${error}`
            );
            return null;
        }

        if (action.name === 'attachConjuredAlteration') {
            return context.player.archives.find((c) => c.id === action.conjuredAlteration);
        }

        return action.upgrade;
    }

    /**
     * An alteration helps or harms by its printed stat changes (+1, -3, +X), or harms when it
     * stops the unit attacking or blocking (Mind Maze).
     */
    classifyAlteration(card) {
        const data = card && card.cardData;
        if (!data) {
            return 'neutral';
        }

        const signs = ['attack', 'life', 'recover']
            .map((stat) => String(data[stat] === undefined ? '' : data[stat]).trim()[0])
            .filter((sign) => sign === '+' || sign === '-');
        if (signs.includes('-') && !signs.includes('+')) {
            return 'harm';
        }

        if (signs.includes('+') && !signs.includes('-')) {
            return 'help';
        }

        if (!this.attachedEffectsOn()) {
            return /cannot attack/i.test(data.text || '') ? 'harm' : 'neutral';
        }

        if (HarmfulAlterationText.some((text) => text.test(data.text || ''))) {
            return 'harm';
        }

        // no printed stat change (and unreleased cards have no data): what its effects do
        const weight = this.attachedEffects(card).reduce(
            (sum, effect) => sum + this.attachedEffectWeight(effect),
            0
        );
        return weight > 0 ? 'help' : weight < 0 ? 'harm' : 'neutral';
    }

    attachedEffectsOn() {
        return !!(this.player.profile && this.player.profile.attachedEffects);
    }

    /**
     * The effects an alteration gives the unit it is attached to (its whileAttached effects),
     * each with a type and an EffectValue.
     */
    attachedEffects(card) {
        if (!card || !card.abilities) {
            return [];
        }

        const effects = [];
        for (const ability of card.abilities.persistentEffects.filter((a) => a.whileAttached)) {
            for (const factory of [].concat(ability.effect || [])) {
                try {
                    const built = factory(card.game, card, {});
                    if (built && built.effect) {
                        effects.push(built.effect);
                    }
                } catch (error) {
                    // an effect that needs more than the card to be built is left out
                }
            }
        }

        return effects;
    }

    // how much an attached effect counts for (positive) or against its unit
    attachedEffectWeight(effect) {
        if (AttachedEffectWeights[effect.type] !== undefined) {
            return AttachedEffectWeights[effect.type];
        }

        const value = numericValue(effect);
        if (effect.type === 'multiplyDamage' && value !== null) {
            return value > 1 ? -1 : 0;
        }

        const kind = this.classifyEffect(effect);
        return kind === 'help' ? 1 : kind === 'harm' ? -1 : 0;
    }

    classifyLastingEffect(action, context) {
        let effects;
        try {
            action.update(context);
            effects = [].concat(action.effect || []);
        } catch (error) {
            // a card's effect properties may need more than the bot can give before it chooses
            logger.warn(`Bot could not work out the effect of ${context.source.name}: ${error}`);
            return 'neutral';
        }

        const kinds = new Set(effects.map((e) => this.classifyEffect(e && e.effect)));
        kinds.delete('neutral');
        return kinds.size === 1 ? [...kinds][0] : 'neutral';
    }

    classifyEffect(effect) {
        if (!effect) {
            return 'neutral';
        }

        if (HelpfulEffects.includes(effect.type)) {
            return 'help';
        }

        if (HarmfulEffects.includes(effect.type)) {
            return 'harm';
        }

        // a static effect wraps its value in an EffectValue
        const value = effect.value && effect.value.value !== undefined ? effect.value.value : null;
        if (ModifyEffects.includes(effect.type) && typeof value === 'number') {
            return value > 0 ? 'help' : value < 0 ? 'harm' : 'neutral';
        }

        return 'neutral';
    }
}

// an effect's value when it is a number (a static effect wraps it in an EffectValue)
function numericValue(effect) {
    const value = effect.value && effect.value.value !== undefined ? effect.value.value : null;
    return typeof value === 'number' ? value : null;
}

BotChoicePolicy.numericValue = numericValue;

/**
 * A unit's attack and life with its printed values swapped, as the swap cards work them out:
 * the printed life with its attack changes, and the printed attack with its life changes.
 * @param {Object} stats - its attack and life now (the card, or the scorer's model of it)
 * @returns {{attack: number, life: number}|null} null when a printed value is not a number (X)
 */
function swappedStats(card, stats) {
    const printedAttack = card.printedAttack;
    const printedLife = card.printedLife;
    if (typeof printedAttack !== 'number' || typeof printedLife !== 'number') {
        return null;
    }

    return {
        attack: Math.max(0, stats.attack - printedAttack + printedLife),
        life: Math.max(0, stats.life - printedLife + printedAttack)
    };
}

BotChoicePolicy.swappedStats = swappedStats;
BotChoicePolicy.recalledCards = recalledCards;

// a move's properties for the context; none when they need more than it holds (a target not
// chosen yet)
function moveProperties(action, context) {
    try {
        return (context && action.propertyFactory(context)) || {};
    } catch (error) {
        return {};
    }
}

/**
 * The cards a move to hand takes when the card chosen only names them (Recollect: a ready spell
 * in play, for its copies in the discard pile).
 * @param {Object[]} actions
 * @param {Object} card - the card chosen
 * @param {Object} context - with that card as the target
 * @returns {Object[]|null} null when the actions are no such move
 */
function recalledCards(actions, card, context) {
    if (actions.length !== 1 || actions[0].name !== 'move') {
        return null;
    }

    const { target, destination } = moveProperties(actions[0], context);
    return destination === 'hand' && Array.isArray(target) && !target.includes(card)
        ? target
        : null;
}

// whether the actions only return the card to its owner's hand from a pile (the discard pile,
// or the deck), not from play: a card gained (Moon's Blessing's ready spell, Glory Aspirant's
// card from the deck), where a unit returned from play is harmed. Read from where the card is,
// as the action's locations are reset to their defaults (play area and spellboard) when the
// engine checks the ability; a move's destination too, so it is read from the card's own
// properties for the context
function returnsFromPile(actions, card, context) {
    return (
        actions.length > 0 &&
        actions.every(
            (a) =>
                a.name === 'returnToHand' ||
                (a.name === 'move' && moveProperties(a, context).destination === 'hand')
        ) &&
        !['play area', 'spellboard'].includes(card.location)
    );
}

module.exports = BotChoicePolicy;
