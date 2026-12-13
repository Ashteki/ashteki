import io from 'socket.io-client';
import { patch } from 'jsondiffpatch';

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
            reconnectionAttempts: 5,
            // deltas=1 asks for gamestatepatch updates; without it the server sends full states.
            query: state.auth.token ? { token: state.auth.token, deltas: '1' } : { deltas: '1' }
        });

        dispatch(gameSocketConnecting(url + '/' + name, gameSocket));

        gameSocket.on('connect', () => {
            dispatch(gameSocketConnected(gameSocket));
        });

        gameSocket.on('connect_error', (err) => {
            if (state.lobby.socket) {
                state.lobby.socket.emit('connectfailed');
            }

            dispatch(gameSocketConnectError(err));
        });

        gameSocket.on('disconnect', () => {
            dispatch(gameSocketDisconnected(gameSocket.gameClosing));
        });

        gameSocket.on('reconnecting', (attemptNumber) => {
            dispatch(gameSocketReconnecting(attemptNumber));
        });

        gameSocket.on('reconnect', () => {
            dispatch(gameSocketReconnected());
        });

        gameSocket.on('reconnect_failed', () => {
            dispatch(gameSocketConnectFailed());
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
            url: 'api/game/' + gameId + '/replay/',
            cache: true
        },
        type: 'GET'
    };
}

export function startGameReplay(replayData) {
    return {
        type: 'START_REPLAY',
        replayData: replayData
    }
}
export function clearGameReplay() {
    return {
        type: 'CLEAR_GAMEREPLAY'
    };
}
