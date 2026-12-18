/**
 * At the end of the round a bot keeps every ready die on its power side, as the pin prompt
 * offers a person (its power dice are selected for it): a power die pays for anything its class
 * or basic side would, so there is no reason to roll it again.
 */
class BotPinStrategy {
    constructor(player) {
        this.player = player;
    }

    execute(prompt) {
        // the prompt has selected the player's ready power dice; Done pins them
        prompt.menuCommand(this.player, 'done');
    }
}

module.exports = BotPinStrategy;
