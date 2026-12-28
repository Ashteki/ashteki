const eventUrl = (slug, path = '') => `/api/events/${encodeURIComponent(slug)}${path}`;

// Anyone can see the tournaments; asUser sends the login, for what that shows more of
export function loadEvents(asUser) {
    return {
        types: ['REQUEST_EVENTS', 'RECEIVE_EVENTS'],
        skipAuth: !asUser,
        APIParams: { url: '/api/events', cache: false }
    };
}

export function loadEvent(slug, asUser) {
    return {
        types: ['REQUEST_EVENT', 'RECEIVE_EVENT'],
        skipAuth: !asUser,
        APIParams: { url: eventUrl(slug), cache: false }
    };
}

// A change to a tournament, or creating one. When it is refused, state.api.CHANGE_EVENT.message
// says why (useEventChange shows it).
function changeEvent(url, type, data) {
    return {
        types: ['CHANGE_EVENT', 'EVENT_CHANGED'],
        APIParams: { url, type, ...(data && { data: JSON.stringify(data) }) }
    };
}

export const createEvent = (settings) => changeEvent('/api/events', 'POST', settings);
export const saveEvent = (slug, settings) => changeEvent(eventUrl(slug), 'PUT', settings);
export const setEventStatus = (slug, action) =>
    changeEvent(eventUrl(slug, '/status'), 'POST', { action });
export const addOrganiser = (slug, username) =>
    changeEvent(eventUrl(slug, '/organisers'), 'POST', { username });
export const removeOrganiser = (slug, username) =>
    changeEvent(eventUrl(slug, `/organisers/${encodeURIComponent(username)}`), 'DELETE');
export const addEventPlayers = (slug, usernames, invite) =>
    changeEvent(eventUrl(slug, '/players'), 'POST', { usernames, invite });
export const changeEventPlayer = (slug, username, action) =>
    changeEvent(eventUrl(slug, `/players/${encodeURIComponent(username)}`), 'POST', { action });
export const registerForEvent = (slug) => changeEvent(eventUrl(slug, '/register'), 'POST');
export const withdrawFromEvent = (slug) => changeEvent(eventUrl(slug, '/withdraw'), 'POST');
export const submitEventDeck = (slug, deck) =>
    changeEvent(eventUrl(slug, '/deck'), 'PUT', { deckId: deck._id, isPrecon: !!deck.precon_id });

// A league's Discord names that aren't linked to a user by the Discord bot, for an organiser
export function loadLeagueNames(tag) {
    return {
        types: ['REQUEST_LEAGUE_NAMES', 'RECEIVE_LEAGUE_NAMES'],
        APIParams: { url: `/api/leagues/${encodeURIComponent(tag)}/names`, cache: false }
    };
}

export const linkLeagueName = (tag, discordName, username) =>
    changeEvent(`/api/leagues/${encodeURIComponent(tag)}/names`, 'PUT', { discordName, username });

// Says that a game started without its pairing was a league match's, for an organiser
export const linkLeagueGame = (tag, matchId, gameId) =>
    changeEvent(
        `/api/leagues/${encodeURIComponent(tag)}/matches/${encodeURIComponent(matchId)}/game`,
        'PUT',
        { gameId }
    );

// Whether the user is in a league, and the matches they still have to play
export function loadLeagueMembership(tag) {
    return {
        types: ['REQUEST_LEAGUE_MEMBERSHIP', 'RECEIVE_LEAGUE_MEMBERSHIP'],
        APIParams: { url: `/api/leagues/${encodeURIComponent(tag)}/me`, cache: false }
    };
}

export const joinLeague = (tag) =>
    changeEvent(`/api/leagues/${encodeURIComponent(tag)}/join`, 'POST');
export const leaveLeague = (tag, giveUp) =>
    changeEvent(`/api/leagues/${encodeURIComponent(tag)}/leave`, 'POST', { giveUp });

// A tournament's next round as the server would pair it. choice is { stage: 'swiss' }, or
// { stage: 'cut', size }
export const draftRound = (slug, choice) =>
    changeEvent(eventUrl(slug, '/rounds/draft'), 'POST', choice);
export const publishRound = (slug, round) => changeEvent(eventUrl(slug, '/rounds'), 'POST', round);
export const setRoundDeadline = (slug, deadline) =>
    changeEvent(eventUrl(slug, '/rounds'), 'PUT', { deadline });
export const closeRound = (slug) => changeEvent(eventUrl(slug, '/rounds/close'), 'POST');
export const setMatchResult = (slug, matchId, result) =>
    changeEvent(eventUrl(slug, `/matches/${encodeURIComponent(matchId)}`), 'PUT', result);

// The user's matches in the open rounds of tournaments
export function loadMyMatches() {
    return {
        types: ['REQUEST_MY_MATCHES', 'RECEIVE_MY_MATCHES'],
        APIParams: { url: '/api/account/matches', cache: false }
    };
}

// A game's record, with the decks of a league or tournament game that has finished. Some are only
// shown to some users: asUser sends the login.
export function loadGameRecord(gameId, asUser) {
    return {
        types: ['REQUEST_GAME_RECORD', 'RECEIVE_GAME_RECORD'],
        skipAuth: !asUser,
        APIParams: { url: `/api/game/${encodeURIComponent(gameId)}`, cache: false }
    };
}
