const StateDiffer = require('./StateDiffer');
const { UPDATE, packReplay } = require('../replayFormat');
const PlayerPromptState = require('../game/playerpromptstate');

// What can change in the state with nothing to see on the board: chat (and the game's log,
// which is in it), who is connected or watching, settings, the clocks, and
// prompts (a replay has those of a computer opponent, such as a Chimera)
const ASIDE_KEYS = ['messages', 'spectators', 'muteSpectators'];
const PLAYER_ASIDE_KEYS = [
    'clock',
    'id', // the player's connection
    'connected',
    'disconnected',
    'awol',
    'left',
    'optionSettings',
    'user',
    'avatar',
    'actions', // the main and side actions left this turn
    'promptState',
    // PlayerStateWriter puts the prompt's fields in the player's state as well
    ...Object.keys(new PlayerPromptState().getState())
];

// Whether a delta changes anything that shows in the game
function changesGame({ players = {}, ...rest }) {
    return (
        Object.keys(rest).some((key) => !ASIDE_KEYS.includes(key)) ||
        Object.values(players).some((player) =>
            Object.keys(player).some((key) => !PLAYER_ASIDE_KEYS.includes(key))
        )
    );
}

/**
 * Collects a game's replay while it is played: the first state, then what changed at each step
 * (see replayFormat.js).
 */
class ReplayRecorder {
    constructor(gameId) {
        this.gameId = gameId;
        this.differ = new StateDiffer();
        // as JSON, which takes less memory than the objects
        this.steps = [];
        this.savedSteps = 0;
    }

    /**
     * Adds a step. An update is left out if nothing in the game changed (changesGame), and the
     * next step has what did, such as chat; a step with any other tag is always kept, as those
     * mark points in the game.
     * @param {string} tag - what the step is, such as begin-turn
     * @param {object} state - the state from GameStateWriter
     */
    add(tag, state) {
        const isUpdate = tag === UPDATE;
        const update = this.differ.next(this.gameId, state, isUpdate ? changesGame : undefined);
        if (isUpdate && !update) {
            return;
        }

        this.steps.push(JSON.stringify({ tag, state: update?.full, delta: update?.delta }));
    }

    /**
     * The whole replay so far, to replace the one saved before it, or null if that has every step.
     * @returns {{ gameId: string, steps: number, data: string } | null} data is base64
     */
    pack() {
        if (this.steps.length === this.savedSteps) {
            return null;
        }

        this.savedSteps = this.steps.length;
        return {
            gameId: this.gameId,
            steps: this.steps.length,
            data: packReplay(this.gameId, this.steps).toString('base64')
        };
    }
}

module.exports = ReplayRecorder;
