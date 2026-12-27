import { patch } from 'jsondiffpatch';

/**
 * The steps of a replay, [{ tag, state } or { tag, delta }, ...]. Replays are kept as the first
 * state and what changed at each step after it (server/replayFormat.js); older ones, and files
 * downloaded from them, have every state.
 */
export function replaySteps(replay) {
    return replay?.format === 'deltas' ? replay.steps : replay;
}

/**
 * The full game state at a step, as a new copy. It is worked out when it is shown, as a game has
 * hundreds of steps and all their states would take hundreds of megabytes.
 */
export function replayStateAt(steps, index) {
    let start = index;
    while (!steps[start].state) {
        start--;
    }

    let state = structuredClone(steps[start].state);
    for (let i = start + 1; i <= index; i++) {
        if (steps[i].delta) {
            // copied, as patch puts the delta's values into the state
            state = patch(state, structuredClone(steps[i].delta));
        }
    }

    return state;
}
