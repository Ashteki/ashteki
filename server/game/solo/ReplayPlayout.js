const ReplayPosition = require('./ReplayPosition');
const { remainingLife, unitValue } = require('./BotCombat');

/**
 * Plays a replay's position out to the end of the game with bots, so bot profiles can be
 * compared from the positions people reached rather than those bots reach against each other.
 *
 * The position is rebuilt by ReplayPosition (approximately: lasting effects, ability limits
 * used and the event history are lost); the player whose turn begins is the seat, the other
 * player its opponent, each played by the profile given. The deck order is the snapshot's, so
 * both players draw what the players drew; dice rolls and shuffles after that come from
 * Math.random, so seeding it before each play gives the same game for the same choices.
 */
class ReplayPlayout {
    /**
     * @param {Object} options
     * @param {Object[]} options.cards - card data, as CardDataLoader.loadCards returns it
     * @param {number} [options.maxRounds] - a game still going after this many rounds is a draw
     */
    constructor({ cards, maxRounds = 30 }) {
        this.positions = new ReplayPosition({ cards });
        this.positions.runner.maxRounds = maxRounds;
    }

    /**
     * @param {Object} replay - from ReplayFile
     * @param {Object} snapshot - one of its begin-turn snapshots
     * @param {Object} profiles
     * @param {string} profiles.seat - the BotProfile of the player whose turn begins
     * @param {string} profiles.opponent - the BotProfile of the other player
     * @returns {{seat: string, outcome: string, winner: string|null, seatWon: boolean,
     *   rounds: number, lead: {board: number, life: number}, approximate: boolean,
     *   errors: string[]}} rounds counts those played from the position, the position's own
     *   included; lead is the seat's at the position (see leads)
     */
    play(replay, snapshot, profiles) {
        const names = Object.keys(snapshot.state.players);
        const seat = names.find((name) => snapshot.state.players[name].activePlayer);
        const opponent = names.find((name) => name !== seat);
        const built = this.positions.build(replay, snapshot, {
            profiles: { [seat]: profiles.seat, [opponent]: profiles.opponent }
        });
        const { game, errors } = built;
        const startRound = game.round;
        const lead = leads(built.player);

        let outcome;
        // ReplayPosition stops answering prompts at the seat's action window; the bots go on
        game.answeringBotPrompts = false;
        try {
            outcome = this.positions.runner.runToEnd(game, errors);
        } catch (error) {
            errors.push(error);
            outcome = 'error';
        }

        const winner = game.winner ? game.winner.name : null;
        return {
            seat,
            outcome,
            winner,
            seatWon: winner === seat,
            rounds: game.round - startRound + 1,
            lead,
            approximate: built.mismatches.length > 0 || built.lost.length > 0,
            errors: errors.map((e) => (e && e.stack) || String(e))
        };
    }
}

/**
 * The seat's lead in a game: its units' attack and life left minus the opponent's, and its
 * phoenixborn's life left minus theirs.
 * @param {Object} seat - the engine player
 */
function leads(seat) {
    const side = (player) => ({
        board: player.unitsInPlay.reduce((sum, unit) => sum + unitValue(unit), 0),
        life: remainingLife(player.phoenixborn)
    });
    const mine = side(seat);
    const theirs = side(seat.opponent);
    return { board: mine.board - theirs.board, life: mine.life - theirs.life };
}

module.exports = { ReplayPlayout, leads };
