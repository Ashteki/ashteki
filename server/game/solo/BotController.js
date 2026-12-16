const logger = require('../../log');
const AllPlayerPrompt = require('../gamesteps/allplayerprompt');
const SelectCardPrompt = require('../gamesteps/selectcardprompt');
const UiPrompt = require('../gamesteps/uiprompt');
const BotChoicePolicy = require('./BotChoicePolicy');

/**
 * Answers the prompts that wait on a bot player, through the same input calls a human's
 * client uses (menuButton, cardClicked). The game calls answerPrompt() after its pipeline
 * stops; the policy decides which option to take.
 */
class BotController {
    constructor(game, player, policy = new BotChoicePolicy(player)) {
        this.game = game;
        this.player = player;
        this.policy = policy;
        this.reportedStalls = new Set();
    }

    /**
     * Finds the prompt the pipeline is waiting on, if it is waiting on this bot.
     * @returns {UiPrompt|null}
     */
    getPromptForBot() {
        let step = this.game.pipeline.getCurrentStep();
        while (step && step.pipeline && step.pipeline.length > 0) {
            step = step.pipeline.getCurrentStep();
        }

        if (
            !(step instanceof UiPrompt) ||
            step.isComplete() ||
            !step.activeCondition(this.player)
        ) {
            return null;
        }

        // the bot's strategies answer these (first five, pins, discards) as they continue
        if (step instanceof AllPlayerPrompt) {
            return null;
        }

        return step;
    }

    /**
     * Answers the prompt waiting on this bot, if there is one.
     * @returns {boolean} true if it gave an answer the prompt accepted
     */
    answerPrompt() {
        const prompt = this.getPromptForBot();
        if (!prompt) {
            return false;
        }

        // any other prompt is answered from its buttons
        const answered =
            prompt instanceof SelectCardPrompt
                ? this.answerCardSelect(prompt)
                : this.answerMenu(prompt);

        if (!answered) {
            this.reportStall(prompt);
        }

        return answered;
    }

    answerMenu(prompt) {
        const buttons = (prompt.activePrompt(this.player).buttons || []).filter((b) => !b.disabled);
        if (buttons.length === 0) {
            return false;
        }

        const button = this.policy.chooseButton(buttons, prompt);
        return this.game.menuButton(this.player.name, button.arg, prompt.uuid, button.method);
    }

    answerCardSelect(prompt) {
        const selector = prompt.selector;
        const context = prompt.context;
        // a second click on a card deselects it, so each card is offered once
        const cards = [...new Set(selector.getAllLegalTargets(context))];
        const ranked = this.policy.rankCards(prompt, cards);

        for (const { card, score } of ranked) {
            if (prompt.isComplete() || selector.hasReachedLimit(prompt.selectedCards, context)) {
                break;
            }

            if (score <= 0 && selector.hasEnoughSelected(prompt.selectedCards, context)) {
                break;
            }

            this.game.cardClicked(this.player.name, card.uuid);
        }

        if (!prompt.isComplete()) {
            const done = (prompt.activePrompt(this.player).buttons || []).find(
                (b) => b.arg === 'done' && !b.disabled
            );
            if (done) {
                this.game.menuButton(this.player.name, done.arg, prompt.uuid, done.method);
            }
        }

        return prompt.isComplete();
    }

    reportStall(prompt) {
        if (this.reportedStalls.has(prompt.uuid)) {
            return;
        }

        this.reportedStalls.add(prompt.uuid);
        const title = prompt.promptTitle || prompt.constructor.name;
        logger.warn(`Bot could not answer prompt ${title} in game ${this.game.id}`);
        this.game.addAlert('danger', '{0} could not answer the prompt: {1}', this.player, title);
    }
}

module.exports = BotController;
