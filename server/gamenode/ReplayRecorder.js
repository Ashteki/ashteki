const StateDiffer = require('./StateDiffer');
const { packReplay } = require('../replayFormat');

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
     * @param {string} tag - what the step is, such as begin-turn
     * @param {object} state - the state from GameStateWriter
     */
    add(tag, state) {
        const update = this.differ.next(this.gameId, state);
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
