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

/**
 * Calls visit(state, tag) with the state at each step in turn, in one pass. The next step changes
 * the same object, so visit must copy whatever it keeps.
 */
export function eachReplayState(steps, visit) {
    let state;
    for (const step of steps) {
        if (step.state) {
            state = structuredClone(step.state);
        } else if (step.delta) {
            state = patch(state, structuredClone(step.delta));
        }

        visit(state, step.tag);
    }
}
