const zlib = require('zlib');
const jsondiffpatch = require('jsondiffpatch');

// The format replays are kept in since December 2026: the first step has the game state and each
// later one only what changed since the step before it (a jsondiffpatch delta, or none if nothing
// did). It is stored gzipped, about 30 KB a game where the states themselves are about 20 MB.
//
//   { format: 'deltas', gameId, steps: [{ tag, state }, { tag, delta }, { tag }, ...] }
//
// Before that a replay was a list of full states, [{ gameId, tag, state }, ...]. Replays saved or
// downloaded then are still that, and everything that reads replays takes both. The client's
// reader is client/replaySteps.mjs.
const DELTAS = 'deltas';

/**
 * @param {string} gameId
 * @param {string[]} steps - each step as JSON
 * @returns {Buffer}
 */
function packReplay(gameId, steps) {
    const head = JSON.stringify({ format: DELTAS, gameId }).slice(0, -1);
    return zlib.gzipSync(`${head},"steps":[${steps.join(',')}]}`);
}

/**
 * @param {Buffer} data - from packReplay
 */
function unpackReplay(data) {
    return JSON.parse(zlib.gunzipSync(data).toString());
}

/**
 * A replay in either format as a list of full states, [{ gameId, tag, state }, ...].
 */
function expandReplay(replay) {
    if (replay?.format !== DELTAS) {
        return replay;
    }

    let state;
    return replay.steps.map((step) => {
        if (step.state) {
            state = step.state;
        } else if (step.delta) {
            // patch changes the state it is given, and the step before keeps that one. The delta is
            // copied too, as patch puts its values into the state.
            state = jsondiffpatch.patch(structuredClone(state), structuredClone(step.delta));
        } else {
            state = structuredClone(state);
        }

        return { gameId: replay.gameId, tag: step.tag, state };
    });
}

module.exports = { DELTAS, packReplay, unpackReplay, expandReplay };
