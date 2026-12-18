const logger = require('../../log');
const ChosenDrawPrompt = require('../gamesteps/chosendrawprompt');
const CollectTokenPrompt = require('../gamesteps/CollectTokenPrompt');
const EndGamePrompt = require('../gamesteps/EndGamePrompt');
const GameWonPrompt = require('../gamesteps/GameWonPrompt');
const ManualModePrompt = require('../gamesteps/ManualModePrompt');
const MeditatePrompt = require('../gamesteps/MeditatePrompt');
const RematchPrompt = require('../gamesteps/RematchPrompt');
const ActionWindow = require('../gamesteps/main/actionwindow');
const SelectCardPrompt = require('../gamesteps/selectcardprompt');
const UiPrompt = require('../gamesteps/uiprompt');
const AbilityTargetPlayer = require('../AbilityTargets/AbilityTargetPlayer');
const BotActionScorer = require('./BotActionScorer');
const BotChoicePolicy = require('./BotChoicePolicy');
const { BoardModel } = require('./BotEvaluation');
const BotTurnPolicy = require('./BotTurnPolicy');

/**
 * Answers the prompts that wait on a bot player, through the same input calls a human's
 * client uses (menuButton, cardClicked). The game calls answerPrompt() after its pipeline
 * stops; the policy decides which option to take.
 */
class BotController {
    constructor(
        game,
        player,
        policy = new BotChoicePolicy(player),
        turnPolicy = new BotTurnPolicy(player)
    ) {
        this.game = game;
        this.player = player;
        this.policy = policy;
        this.turnPolicy = turnPolicy;
        this.reportedStalls = new Set();
        // descriptions of the prompts it could not answer, for BotGameRunner's report
        this.stalls = [];
        this.turnWindow = null;
        this.triedActions = new Set();
        // the dice the bot's current meditation still has to turn to their power side, and the
        // card to meditate for each: 'top' for the top of the deck, or a card in hand
        this.meditationDice = [];
        this.meditationCards = [];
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

        // prompts about the game itself, not moves in it, are left to the humans
        const gamePrompts = [EndGamePrompt, GameWonPrompt, ManualModePrompt, RematchPrompt];
        if (gamePrompts.some((type) => step instanceof type)) {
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

        let answered;
        if (prompt instanceof ActionWindow) {
            answered = this.takeTurnStep(prompt);
        } else if (prompt instanceof ChosenDrawPrompt) {
            const button = this.policy.chooseDrawCount(this.buttons(prompt));
            answered = this.answerWithButton(prompt, button);
        } else if (prompt instanceof SelectCardPrompt) {
            answered = this.answerCardSelect(prompt);
        } else if (prompt instanceof MeditatePrompt) {
            answered = this.answerMeditate(prompt);
        } else if (prompt instanceof CollectTokenPrompt) {
            answered = this.answerCollectTokens(prompt);
        } else {
            // any other prompt is answered from its buttons
            answered = this.answerMenu(prompt);
        }

        if (!answered) {
            this.reportStall(prompt);
        }

        return answered;
    }

    takeTurnStep(window) {
        if (window !== this.turnWindow) {
            this.turnWindow = window;
            this.triedActions.clear();
        }

        const step = this.turnPolicy.chooseTurnStep(window, this.triedActions);
        if (step.type === 'action') {
            // an action that fizzles (no target, a warning) is not tried again this turn
            this.triedActions.add(BotTurnPolicy.actionKey(step.action));
            return window.takeAction(this.player, step.action);
        }

        if (step.type === 'attack') {
            return window.attackWith(this.player, step.target, step.attackers);
        }

        if (step.type === 'meditate') {
            this.meditationDice = [...step.dice];
            this.meditationCards = [...(step.cards || step.dice.map(() => 'top'))];
            return this.game.menuButton(this.player.name, 'meditate', window.uuid);
        }

        return this.game.menuButton(this.player.name, 'done', window.uuid);
    }

    /**
     * Meditates the planned card (the top of the deck, or a card in hand) for each planned die,
     * turning the die to its power side (the side a die takes when first clicked), then stops.
     */
    answerMeditate(prompt) {
        const name = this.player.name;
        const die = this.meditationDice[0];
        if (!die) {
            return this.game.menuButton(name, 'done', prompt.uuid);
        }

        if (!prompt.cardSelected) {
            const card = this.meditationCards[0] || 'top';
            if (card === 'top') {
                return (
                    this.game.menuButton(name, 'top', prompt.uuid) || this.stopMeditating(prompt)
                );
            }

            this.game.cardClicked(name, card.uuid);
            return prompt.cardSelected || this.stopMeditating(prompt);
        }

        if (!prompt.diceSelected) {
            this.game.dieClicked(name, die.uuid);
            return prompt.diceSelected || this.stopMeditating(prompt);
        }

        this.meditationDice.shift();
        this.meditationCards.shift();
        return this.game.menuButton(name, 'set', prompt.uuid);
    }

    stopMeditating(prompt) {
        this.meditationDice = [];
        this.meditationCards = [];
        this.game.menuButton(this.player.name, 'clear', prompt.uuid);
        return this.game.menuButton(this.player.name, 'done', prompt.uuid);
    }

    buttons(prompt) {
        return (prompt.activePrompt(this.player).buttons || []).filter((b) => !b.disabled);
    }

    answerWithButton(prompt, button) {
        if (!button) {
            return false;
        }

        return this.game.menuButton(this.player.name, button.arg, prompt.uuid, button.method);
    }

    answerMenu(prompt) {
        const buttons = this.buttons(prompt);
        const button =
            this.playerTargetButton(prompt, buttons) || this.policy.chooseButton(buttons);
        return buttons.length > 0 && this.answerWithButton(prompt, button);
    }

    /**
     * With playerTargets: for the menu of an ability's player target (Summon Blood Puppet's
     * "Opponent's" or "Mine"), the choice the action scorer judged best, so the bot does what
     * it scored. Null for any other menu.
     */
    playerTargetButton(prompt, buttons) {
        const profile = this.player.profile;
        const properties = prompt.properties || {};
        const context = properties.context;
        if (!profile || !profile.playerTargets || !context || !context.ability) {
            return null;
        }

        const target = (context.ability.targets || []).find(
            (t) => t instanceof AbilityTargetPlayer && t.choices === properties.choices
        );
        if (!target) {
            return null;
        }

        const scorer = new BotActionScorer(this.player, this.policy);
        const best = scorer.bestPlayerChoice(target, context, BoardModel.fromPlayer(this.player));
        return (best && buttons.find((b) => b.text === best.choice)) || null;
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

    /**
     * Chooses the status tokens to spend (Spear Master's Spear Volley: 1 damage to a different
     * opposing unit for each): the source's own, which come back each round, up to one for
     * each opposing unit; other units keep theirs for their own abilities. Then done. Its
     * buttons are not offered to the policy: Reset is always accepted, so would never end it.
     */
    answerCollectTokens(prompt) {
        const source = prompt.context.source;
        const wanted = Math.min(source.status || 0, this.player.opponent.unitsInPlay.length);
        const legal = prompt.selector.getAllLegalTargets(prompt.context);
        for (let i = 0; i < wanted && legal.includes(source); i++) {
            this.game.cardClicked(this.player.name, source.uuid);
        }

        this.game.menuButton(this.player.name, 'done', prompt.uuid);
        return prompt.isComplete();
    }

    reportStall(prompt) {
        if (this.reportedStalls.has(prompt.uuid)) {
            return;
        }

        this.reportedStalls.add(prompt.uuid);
        const title = prompt.promptTitle || prompt.constructor.name;
        const menuTitle = prompt.activePrompt(this.player)?.menuTitle;
        this.stalls.push(
            `${prompt.constructor.name} '${title}'${menuTitle ? `: ${menuTitle}` : ''}`
        );
        logger.warn(`Bot could not answer prompt ${title} in game ${this.game.id}`);
        this.game.addAlert('danger', '{0} could not answer the prompt: {1}', this.player, title);
    }
}

module.exports = BotController;
