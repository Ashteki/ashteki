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

// The tag of the steps kept each time the players are sent a new state. The others (begin-turn,
// ability, ...) are kept where the engine calls game.saveReplayState; older replays have only
// those.
const UPDATE = 'update';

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
 * @param {object} replay
 * @param {(tag: string) => boolean} [isWanted] - which steps to return, by tag; all by default
 */
function expandReplay(replay, isWanted = () => true) {
    if (replay?.format !== DELTAS) {
        return replay;
    }

    const steps = [];
    let state;
    let returned = false;
    for (const step of replay.steps) {
        if (step.state) {
            state = step.state;
        } else {
            // patch changes the state it is given, and a step already returned keeps its own
            if (returned) {
                state = structuredClone(state);
            }

            if (step.delta) {
                // copied, as patch puts its values into the state
                state = jsondiffpatch.patch(state, structuredClone(step.delta));
            }
        }

        returned = isWanted(step.tag);
        if (returned) {
            steps.push({ gameId: replay.gameId, tag: step.tag, state });
        }
    }

    return steps;
}

module.exports = { DELTAS, UPDATE, packReplay, unpackReplay, expandReplay };
