const jsondiffpatch = require('jsondiffpatch');

const differ = jsondiffpatch.create({
    // Match cards and dice by uuid so moves between and within piles are small deltas. Anything
    // else (chat messages, log entries) is matched by position, which suits lists that only grow.
    objectHash: (obj, index) => obj.uuid ?? `$$index:${index}`,
    arrays: { detectMove: true, includeValueOnMove: false },
    // The client never reverses a delta, so don't send the values being replaced.
    omitRemovedValues: true
});

/**
 * Remembers the last game state sent over one socket, so that later states can be sent as a delta.
 * The client applies each delta to the state it already holds; seq lets it notice a gap and ask
 * for the full state again.
 */
class StateDiffer {
    constructor() {
        this.reset();
    }

    /**
     * Forget the last state, so the next call to next() returns a full state.
     */
    reset() {
        this.gameId = undefined;
        this.seq = 0;
        this.lastState = undefined;
    }

    /**
     * @param {string} gameId
     * @param {object} state the state from GameStateWriter. It may hold live game objects, so it
     * is copied (as JSON, which is also what reaches the client) before it is kept.
     * @param {(delta: object) => boolean} [isWanted] a delta it returns false for is left for the
     * next call to include, as if this one had not been made
     * @returns {{ full?: object, delta?: object, seq: number, size: number } | null} a full state
     * the first time and when the game changes, otherwise a delta; null when nothing (wanted) changed.
     * size is the length of the full state as JSON.
     */
    next(gameId, state, isWanted = () => true) {
        const json = JSON.stringify(state);
        const snapshot = json === undefined ? null : JSON.parse(json);
        const size = json === undefined ? 0 : json.length;

        if (this.lastState === undefined || this.gameId !== gameId) {
            this.gameId = gameId;
            this.seq++;
            this.lastState = snapshot;

            return { full: snapshot, seq: this.seq, size };
        }

        const delta = differ.diff(this.lastState, snapshot);
        if (delta === undefined || !isWanted(delta)) {
            return null;
        }

        this.seq++;
        this.lastState = snapshot;

        return { delta, seq: this.seq, size };
    }
}

StateDiffer.patch = (state, delta) => jsondiffpatch.patch(state, delta);

module.exports = StateDiffer;
