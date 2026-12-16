const { Level, Magic } = require('../../constants');
const BotController = require('./BotController');
const BotDefenceStrategy = require('./BotDefenceStrategy');
const BotDicePromptStrategy = require('./BotDicePromptStrategy');
const BotFFStrategy = require('./BotFFStrategy');
const BotReactionPolicy = require('./BotReactionPolicy');
const BotTargetCardStrategy = require('./BotTargetCardStrategy');
const DummyPlayer = require('./DummyPlayer');
const { getProfile } = require('./BotProfile');

class BotPlayer extends DummyPlayer {
    constructor(id, user, owner, game, clockdetails, profileName) {
        super(id, user, owner, game, clockdetails);
        this.profile = getProfile(profileName);
        this.firstFiveStrategy = new BotFFStrategy(this);
        this.dicePromptStrategy = new BotDicePromptStrategy(this);
        this.targetCardStrategy = new BotTargetCardStrategy(this);
        this.defenderStrategy = new BotDefenceStrategy(this, game);
        this.botController = new BotController(game, this);
        this.reactionPolicy = new BotReactionPolicy(this);
    }

    /**
     * @param {Object[]} choices - the reactions and interrupts an ability window offers the bot
     * @returns {Object|null} the one to use, or null to pass
     */
    chooseTriggeredAbility(choices) {
        return this.reactionPolicy.choose(choices);
    }

    /**
     * @returns {Object[]} the dice to pay a dice cost with
     */
    chooseCostDice(diceReq, context) {
        return this.reactionPolicy.chooseCostDice(diceReq, context);
    }

    get confirmOneClick() {
        return false;
    }

    get isBot() {
        return true;
    }

    getAllActions(options = {}) {
        const ignoredRequirements = options.ignoreDiceCost ? ['diceCost'] : [];
        if (options.ignoreActionCost) {
            ignoredRequirements.push('actionCost');
        }
        const usableCards = [...this.hand, ...this.spellboard, ...this.unitsInPlay];
        if (this.profile.phoenixbornAbilities && this.phoenixborn) {
            usableCards.push(this.phoenixborn);
        }

        const usable = this.profile.dicePowers
            ? [...usableCards, ...this.powerDice()]
            : usableCards;
        return usable
            .reduce((agg, card) => agg.concat(card.getLegalActions(this, ignoredRequirements)), [])
            .filter((action) => this.hasSomethingToTarget(action));
    }

    // the dice whose powers the bot uses: natural (1 damage to a unit) and, with illusionPower,
    // illusion (lower up to 2 opposing dice)
    powerDice() {
        const magics = [Magic.Natural];
        if (this.profile.illusionPower) {
            magics.push(Magic.Illusion);
        }

        return this.dice.filter(
            (die) => magics.includes(die.magic) && die.level === Level.Power && !die.exhausted
        );
    }

    // A printed action can always be used, even with nothing to target (it then does
    // nothing but spend its costs), so leave those out
    hasSomethingToTarget(action) {
        if (!action.targets || action.targets.length === 0) {
            return true;
        }

        const context = action.createContext(this);
        return (
            (action.gameAction.length > 0 &&
                action.gameAction.some((gameAction) => gameAction.hasLegalTarget(context))) ||
            action.canResolveTargets(context)
        );
    }
}

module.exports = BotPlayer;
