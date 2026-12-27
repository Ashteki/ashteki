export function getLeaguePairings(tag) {
    return {
        types: ['REQUEST_PAIRINGS', 'RECEIVE_PAIRINGS'],
        shouldCallAPI: () => true,
        APIParams: {
            url: `/api/league/${tag.toLowerCase()}/pairings`,
            cache: false,
            data: {
                tag: tag
            }
        }
    };
}

export function clearLeaguePairings() {
    return {
        type: 'CLEAR_PAIRINGS'
    };
}

export function getAllPairings() {
    return {
        types: ['REQUEST_ALL_PAIRINGS', 'RECEIVE_ALL_PAIRINGS'],
        shouldCallAPI: () => true,
        APIParams: {
            url: `/api/league/pairings`,
            cache: false
        }
    };
}

// A league's rounds, games and standings, for its page. choice is { year } or { months }
export function loadLeaguePage(tag, choice) {
    return {
        types: ['REQUEST_LEAGUEPAGE', 'RECEIVE_LEAGUEPAGE'],
        skipAuth: true,
        APIParams: { url: `/api/leagues/${encodeURIComponent(tag)}`, data: choice, cache: false }
    };
}

export function replayStepForward() {
    return {
        type: 'REPLAY_FORWARD'
    };
}

export function replayStepBack() {
    return {
        type: 'REPLAY_BACK'
    };
}

export function replayTurnForward() {
    return {
        type: 'REPLAY_TURN_FORWARD'
    };
}
export function replayRoundForward() {
    return {
        type: 'REPLAY_ROUND_FORWARD'
    };
}
export function replayTurnBack() {
    return {
        type: 'REPLAY_TURN_BACK'
    };
}
export function replayRoundBack() {
    return {
        type: 'REPLAY_ROUND_BACK'
    };
}
