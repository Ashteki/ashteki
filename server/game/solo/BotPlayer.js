const { Level, Magic } = require('../../constants');
const BotChained = require('./BotChained');
const BotFocus = require('./BotFocus');
const BotController = require('./BotController');
const BotDefenceStrategy = require('./BotDefenceStrategy');
const BotDicePromptStrategy = require('./BotDicePromptStrategy');
const BotFFStrategy = require('./BotFFStrategy');
const BotPinStrategy = require('./BotPinStrategy');
const BotReactionPolicy = require('./BotReactionPolicy');
const BotTargetCardStrategy = require('./BotTargetCardStrategy');
const DummyPlayer = require('./DummyPlayer');
const { getProfile } = require('./BotProfile');

// the dice powers moreDicePowers adds; time and artifice depend on the cards they serve, and
// ceremonial costs the phoenixborn a damage, so they are left out
const MoreDicePowers = [Magic.Charm, Magic.Divine, Magic.Astral, Magic.Sympathy];

class BotPlayer extends DummyPlayer {
    constructor(id, user, owner, game, clockdetails, profileName) {
        super(id, user, owner, game, clockdetails);
        this.profile = getProfile(profileName);
        this.firstFiveStrategy = new BotFFStrategy(this);
        this.dicePromptStrategy = new BotDicePromptStrategy(this);
        this.dicePinStrategy = new BotPinStrategy(this);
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
        // the Chained List: no chained reaction spell from hand in the first round
        return this.reactionPolicy.choose(
            choices.filter((context) => !BotChained.breaksRule(this, context.ability, context))
        );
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

        if (this.profile.alterationActions) {
            usableCards.push(...this.alterations());
        }

        const usable = this.profile.dicePowers
            ? [...usableCards, ...this.powerDice()]
            : usableCards;
        return usable
            .reduce((agg, card) => agg.concat(card.getLegalActions(this, ignoredRequirements)), [])
            .filter(
                (action) =>
                    this.hasSomethingToTarget(action) &&
                    !BotChained.breaksRule(this, action) &&
                    // with focusAbilities: no Resonance without a spell with a focus ability
                    !BotFocus.wasted(this, action.card)
            );
    }

    // the alterations the bot controls on its units and phoenixborn, whatever their owner: an
    // alteration's action (Hostage's Ransom, Stasis's Unchain, Spark) is its controller's to use
    alterations() {
        const hosts = [...this.unitsInPlay, ...(this.phoenixborn ? [this.phoenixborn] : [])];
        return hosts
            .reduce((agg, card) => agg.concat(card.upgrades || []), [])
            .filter((upgrade) => upgrade.controller === this);
    }

    // the dice whose powers the bot uses: natural (1 damage to a unit); with illusionPower,
    // illusion (lower up to 2 opposing dice); with moreDicePowers, charm, divine, astral and
    // sympathy (BotTurnPolicy.weightDicePower)
    powerDice() {
        const magics = [Magic.Natural];
        if (this.profile.illusionPower) {
            magics.push(Magic.Illusion);
        }

        if (this.profile.moreDicePowers) {
            magics.push(...MoreDicePowers);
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
