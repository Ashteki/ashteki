const BotController = require('./BotController');
const BotDefenceStrategy = require('./BotDefenceStrategy');
const BotDicePromptStrategy = require('./BotDicePromptStrategy');
const BotFFStrategy = require('./BotFFStrategy');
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
        const result = usableCards.reduce(
            (agg, card) => agg.concat(card.getLegalActions(this, ignoredRequirements)),
            []
        );
        return result;
    }
}

module.exports = BotPlayer;
