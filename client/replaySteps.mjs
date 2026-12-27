import { patch } from 'jsondiffpatch';

/**
 * The steps of a replay, each with its full game state: [{ tag, state }, ...]. Replays are kept as
 * the first state and what changed at each step after it (server/replayFormat.js); older ones, and
 * files downloaded from them, already have every state.
 */
export function replaySteps(replay) {
    if (replay?.format !== 'deltas') {
        return replay;
    }

    let state;
    return replay.steps.map((step) => {
        if (step.state) {
            state = step.state;
        } else {
            // patch changes the state it is given, and puts the delta's values into it
            state = structuredClone(state);
            if (step.delta) {
                state = patch(state, structuredClone(step.delta));
            }
        }

        return { tag: step.tag, state };
    });
}
