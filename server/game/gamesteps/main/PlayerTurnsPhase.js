const ChimeraTurn = require('../ChimeraTurn');
const DragonbornTurn = require('../DragonbornTurn');
const Phase = require('../phase');
const SimpleStep = require('../simplestep');
const ActionWindow = require('./actionwindow');

class PlayerTurnsPhase extends Phase {
    constructor(game) {
        super(game, 'playerturns');
        this.initialise([new SimpleStep(game, () => this.beginTurn())]);
    }

    beginTurn() {
        this.game.beginTurn();
        this.game.activePlayer.beginTurn();

        // a bot takes its turn in the same action window as a human, answered by its BotController
        if (this.game.activePlayer.isDummy && !this.game.activePlayer.isBot) {
            if (this.game.isChimera) {
                this.queueStep(new ChimeraTurn(this.game));
            } else if (this.game.isDragonborn) {
                this.queueStep(new DragonbornTurn(this.game));
            }
        } else {
            this.queueStep(new ActionWindow(this.game));
        }

        this.queueStep(new SimpleStep(this.game, () => this.game.raiseEndTurnEvent()));
        this.queueStep(new SimpleStep(this.game, () => this.queueNextTurn()));
    }

    queueNextTurn() {
        const player = this.game.activePlayer;
        if (player.extraTurns > 0) {
            player.extraTurns -= 1;
            // the round ends when both players pass in a row: this turn came after the
            // opponent's pass, so if it wasn't a pass that one no longer counts
            if (!player.passedMain && player.opponent) {
                player.opponent.passedMain = false;
            }

            this.game.addAlert('info', '{0} takes an additional turn', player);
            this.queueStep(new SimpleStep(this.game, () => this.beginTurn()));
        } else if (
            this.game.activePlayer.passedMain &&
            this.game.activePlayer.opponent.passedMain
        ) {
            this.game.addAlert('info', 'Both players passed their main action.');
        } else {
            this.game.switchActivePlayer();
            this.queueStep(new SimpleStep(this.game, () => this.beginTurn()));
        }
    }
}

module.exports = PlayerTurnsPhase;
