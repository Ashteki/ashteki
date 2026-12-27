const PlayerAction = require('./PlayerAction');

/** The player takes another turn after this one (see PlayerTurnsPhase.queueNextTurn). */
class TakeExtraTurnAction extends PlayerAction {
    setup() {
        super.setup();
        this.name = 'takeExtraTurn';
        this.effectMsg = 'take an additional turn after this one';
    }

    defaultTargets(context) {
        return context.player;
    }

    getEvent(player, context) {
        return super.createEvent('unnamedEvent', { player, context }, () => {
            player.extraTurns += 1;
            context.game.addAlert(
                'danger',
                '{0} will take an additional turn after this one',
                player
            );
        });
    }
}

module.exports = TakeExtraTurnAction;
