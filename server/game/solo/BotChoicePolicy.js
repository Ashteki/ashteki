const logger = require('../../log');
const { Magic } = require('../../constants');
const Die = require('../Die');
const SequentialForEachAction = require('../GameActions/SequentialForEachAction');
const { preventsOnce } = require('./BotCombat');
const BotControllerHarm = require('./BotControllerHarm');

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
const HarmfulEffects = ['abilityRestrictions', 'blank', 'bound', 'exhausted', 'feeble'];
const ModifyEffects = ['modifyAttack', 'modifyLife', 'modifyRecover'];
// with attachedEffects: more effects an alteration may give its unit, and how much each counts
// for or against the unit; a unit kept exhausted outweighs a small help on the same card
// (Hostage: exhausted, and cannot be attacked)
const AttachedEffectWeights = {
    exhausted: -3,
    cannotBeGuarded: -1,
    preventBlock: -1,
    preventGuard: -1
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
     */
    rankTargets(actions, cards, context, targetName) {
        const removedTokens = actions
            .filter((action) => action.name === 'removeToken')
            .map((action) => action.type);
        const fixedEffect = actions.some((a) => a.name === 'applyLastingEffect')
            ? null
            : this.getEffect(actions, context);
        const damage = this.damageAmount(actions, context);
        const hits = damage ? 1 + this.followUpHits(actions, context, targetName) : 0;
        return cards
            .map((card) => {
                const effect = returnsFromPile(actions, card)
                    ? 'help'
                    : fixedEffect ||
                      this.getEffect(actions, this.contextFor(context, targetName, card));
                let score = this.scoreCard(card, effect, removedTokens);
                if (score > 0 && damage && this.destroys(damage, card, hits)) {
                    // damage that destroys a unit beats more damage on a bigger one, also when
                    // the ability's further hits, at targets the bot chooses, finish it
                    score += 20;
                }

                return { card, score };
            })
            .sort((a, b) => b.score - a.score);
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
     * @param {Object} card
     * @param {number} [hits] - the hits it can take, armor preventing damage from each, and an
     *   astral die on the card 1 damage once
     */
    destroys(damage, card, hits = 1) {
        if (card.life === undefined || card.damage === undefined) {
            return false;
        }

        const dealt = Math.max(0, damage - (card.armor || 0)) * hits - preventsOnce(card);
        return dealt >= card.life - card.damage;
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

        return 10 + this.cardValue(card);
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

// whether the actions only return the card to its owner's hand from a pile (the discard pile),
// not from play: a card gained (Moon's Blessing's ready spell), where a unit returned from play
// is harmed. Read from where the card is, as the action's locations are reset to their defaults
// (play area and spellboard) when the engine checks the ability
function returnsFromPile(actions, card) {
    return (
        actions.length > 0 &&
        actions.every((a) => a.name === 'returnToHand') &&
        !['play area', 'spellboard'].includes(card.location)
    );
}

module.exports = BotChoicePolicy;
