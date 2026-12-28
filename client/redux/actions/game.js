import io from 'socket.io-client';
import { patch } from 'jsondiffpatch';

import { watchSocketOnResume } from '../../socketResume.mjs';

export function receiveGames(games) {
    return {
        type: 'RECEIVE_GAMES',
        games: games
    };
}

export function loadUserGames(months, gameType, hasReplay) {
    return {
        types: ['REQUEST_USERGAMES', 'RECEIVE_USERGAMES'],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/games',
            cache: false,
            data: {
                months: months,
                gameType: gameType,
                hasReplay: hasReplay
            }
        }
    };
}

export function loadReplays() {
    return {
        types: ['REQUEST_REPLAYS', 'RECEIVE_REPLAYS'],
        shouldCallAPI: () => true,
        APIParams: {
            url: '/api/games',
            cache: false,
            data: {
                hasReplay: true
            }
        }
    };
}

export function loadLeague(tag, months, pairings) {
    return {
        types: ['REQUEST_TAGREPORT', 'RECEIVE_TAGREPORT'],
        shouldCallAPI: () => true,
        APIParams: {
            url: 'api/games/report/' + tag,
            data: {
                months: months,
                pairings: pairings
            },
            cache: false
        },
        type: 'GET'
    };
}

export function startNewGame(gameType) {
    return {
        type: 'START_NEWGAME',
        gameType: gameType
    };
}

export function cancelNewGame() {
    return {
        type: 'CANCEL_NEWGAME'
    };
}

// The published or precon deck to select in the next game the user creates or joins, or undefined for
// none (client/playDeck.mjs): { id, name, preconGroup }, where id is a published deck's shareId and
// preconGroup a precon's groupName
export function setPlayDeck(deck) {
    return {
        type: 'SET_PLAY_DECK',
        deck: deck
    };
}

export function clearGameState() {
    return {
        type: 'CLEAR_GAMESTATE'
    };
}

export function receiveGameState(game, username) {
    return (dispatch) => {
        dispatch({
            type: 'LOBBY_MESSAGE_RECEIVED',
            message: 'gamestate',
            args: [game, username]
        });
    };
}

export function joinPasswordGame(game, type) {
    return {
        type: 'JOIN_PASSWORD_GAME',
        game: game,
        joinType: type
    };
}

export function receivePasswordError(message) {
    return {
        type: 'RECEIVE_PASSWORD_ERROR',
        message: message
    };
}

export function cancelPasswordJoin() {
    return {
        type: 'CANCEL_PASSWORD_JOIN'
    };
}

export function gameSocketConnecting(host, socket) {
    return {
        type: 'GAME_SOCKET_CONNECTING',
        host: host,
        socket: socket
    };
}

export function gameSocketConnected(socket) {
    return {
        type: 'GAME_SOCKET_CONNECTED',
        socket: socket
    };
}

export function gameSocketConnectError() {
    return {
        type: 'GAME_SOCKET_CONNECT_ERROR'
    };
}

export function gameSocketDisconnected() {
    return {
        type: 'GAME_SOCKET_DISCONNECTED'
    };
}

export function gameSocketReconnecting() {
    return {
        type: 'GAME_SOCKET_RECONNECTING'
    };
}

export function gameSocketReconnected() {
    return {
        type: 'GAME_SOCKET_RECONNECTED'
    };
}

export function gameSocketConnectFailed() {
    return {
        type: 'GAME_SOCKET_CONNECT_FAILED'
    };
}

export function gameResponseTimeReceived(responseTime) {
    return {
        type: 'GAME_SOCKET_RESPONSE_TIME_RECEIVED',
        responseTime: responseTime
    };
}

export function connectGameSocket(url, name) {
    return (dispatch, getState) => {
        let state = getState();

        let gameSocket = io.connect(url, {
            path: '/' + name + '/socket.io',
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            // Keep trying: a phone can be in the background or offline for a while.
            reconnectionAttempts: Infinity,
            // deltas=1 asks for gamestatepatch updates; without it the server sends full states.
            query: state.auth.token ? { token: state.auth.token, deltas: '1' } : { deltas: '1' }
        });

        dispatch(gameSocketConnecting(url + '/' + name, gameSocket));

        let hasConnected = false;
        let reportedConnectFailed = false;

        gameSocket.on('connect', () => {
            hasConnected = true;
            dispatch(gameSocketConnected(gameSocket));
        });

        gameSocket.on('connect_error', (err) => {
            // Tell the lobby once if the hand-off fails. Not when a reconnect fails: the game node
            // would post an alert each time and mark a started game as finished.
            if (!hasConnected && !reportedConnectFailed && state.lobby.socket) {
                reportedConnectFailed = true;
                state.lobby.socket.emit('connectfailed');
            }

            dispatch(gameSocketConnectError(err));
        });

        gameSocket.on('disconnect', () => {
            dispatch(gameSocketDisconnected(gameSocket.gameClosing));
        });

        // socket.io 4 sends the reconnection events from the manager, not the socket.
        gameSocket.io.on('reconnect_attempt', (attemptNumber) => {
            dispatch(gameSocketReconnecting(attemptNumber));
        });

        gameSocket.io.on('reconnect', () => {
            dispatch(gameSocketReconnected());
        });

        gameSocket.io.on('reconnect_failed', () => {
            dispatch(gameSocketConnectFailed());
        });

        watchSocketOnResume(document, gameSocket, {
            // games.socket is only set once this socket connects; a different one replaced it
            isCurrent: () => {
                const current = getState().games.socket;
                return !gameSocket.gameClosing && (current === undefined || current === gameSocket);
            }
        });

        // The server sends the full state first, then only what changed (gamestatepatch). These
        // hold the last state the server sent, apart from what the reducers do to the copy in redux.
        let serverState;
        let serverSeq;
        let awaitingFullState = false;

        const dispatchGameState = () => {
            state = getState();

            dispatch(
                receiveGameState(
                    structuredClone(serverState),
                    state.auth.user ? state.auth.user.username : undefined
                )
            );
        };

        gameSocket.on('gamestate', (game, seq) => {
            serverState = game;
            serverSeq = seq;
            awaitingFullState = false;
            dispatchGameState();
        });

        gameSocket.on('gamestatepatch', (delta, seq) => {
            if (serverState === undefined || serverSeq === undefined || seq !== serverSeq + 1) {
                // missed an update: ask for the full state again, once
                serverState = undefined;
                serverSeq = undefined;
                if (!awaitingFullState) {
                    awaitingFullState = true;
                    gameSocket.emit('requestgamestate');
                }

                return;
            }

            serverState = patch(serverState, delta);
            serverSeq = seq;
            dispatchGameState();
        });

        gameSocket.on('cleargamestate', () => {
            serverState = undefined;
            serverSeq = undefined;
            dispatch(clearGameState());
        });

        gameSocket.on('playertyping', (username, isTyping) => {
            dispatch(playerTyping(username, isTyping));
        });

        setInterval(() => {
            if (getState().lobby.currentGame?.started) {
                const start = Date.now();

                // volatile, so the packet will be discarded if the socket is not connected
                gameSocket.volatile.emit('ping', () => {
                    const latency = Date.now() - start;
                    dispatch(gameResponseTimeReceived(latency));
                });
            }
        }, 10000);
    };
}

export function gameSocketClosed(message) {
    return {
        type: 'GAME_SOCKET_CLOSED',
        message: message
    };
}

export function gameSocketClose() {
    return (dispatch) => {
        return dispatch(gameSocketClosed());
    };
}

export function closeGameSocket() {
    return (dispatch, getState) => {
        let state = getState();

        if (state.games.socket) {
            state.games.socket.gameClosing = true;
            state.games.socket.close();
        }

        return dispatch(gameSocketClosed());
    };
}

export function gameStarting() {
    return {
        type: 'GAME_STARTING'
    };
}

export function startGame(id) {
    return (dispatch, getState) => {
        let state = getState();

        if (state.lobby.socket) {
            state.lobby.socket.emit('startgame', id);
        }

        return dispatch(gameStarting());
    };
}

export function leaveGame(id) {
    return (dispatch, getState) => {
        let state = getState();

        if (state.lobby.socket) {
            state.lobby.socket.emit('leavegame', id);
        }

        return dispatch(gameSocketClose());
    };
}

export function loadTaggedGames(tag, months) {
    return {
        types: ['REQUEST_TAGGEDGAMES', 'RECEIVE_TAGGEDGAMES'],
        shouldCallAPI: () => true,
        APIParams: {
            url: 'api/games/' + tag,
            data: {
                months: months
            },
            cache: false
        },
        type: 'GET'
    };
}

export function playerTyping(username, active) {
    return {
        type: 'PLAYER_TYPED',
        active: active
    };
}

export function loadGameReplay(gameId) {
    return {
        types: ['REQUEST_GAMEREPLAY', 'RECEIVE_GAMEREPLAY'],
        shouldCallAPI: () => true,
        APIParams: {
            // from the root, as pages such as /leagues/phx load replays too
            url: '/api/game/' + gameId + '/replay/',
            cache: true
        },
        type: 'GET'
    };
}

// A game's replay for its report. Unlike loadGameReplay it doesn't start showing the replay. asUser
// sends the login, as some tournaments' games are only shown to some users.
export function loadReportReplay(gameId, asUser) {
    return {
        types: ['REQUEST_REPORTREPLAY', 'RECEIVE_REPORTREPLAY'],
        skipAuth: !asUser,
        APIParams: { url: `/api/game/${encodeURIComponent(gameId)}/replay`, cache: true }
    };
}

export function startGameReplay(replayData) {
    return {
        type: 'START_REPLAY',
        replayData: replayData
    };
}
export function clearGameReplay() {
    return {
        type: 'CLEAR_GAMEREPLAY'
    };
}
