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
        const effect = this.getEffect(prompt);
        const removedTokens = this.getActions(prompt)
            .filter((action) => action.name === 'removeToken')
            .map((action) => action.type);
        return cards
            .map((card) => ({ card, score: this.scoreCard(card, effect, removedTokens) }))
            .sort((a, b) => b.score - a.score);
    }

    scoreCard(card, effect, removedTokens) {
        if (effect === 'neutral') {
            return 0;
        }

        const mine = card.controller === this.player;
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
     * Works out whether the prompt's effect is good or bad for the cards chosen.
     * @returns {'harm'|'help'|'neutral'}
     */
    getEffect(prompt) {
        const effects = new Set(this.getActions(prompt).map((a) => this.classifyAction(a)));
        effects.delete('neutral');
        return effects.size === 1 ? [...effects][0] : 'neutral';
    }

    classifyAction(action) {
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

        return 'neutral';
    }
}

module.exports = BotChoicePolicy;
