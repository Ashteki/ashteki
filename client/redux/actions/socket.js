import io from 'socket.io-client';

import * as actions from '.';

export function socketMessageSent(message) {
    return {
        type: 'SOCKET_MESSAGE_SENT',
        message: message
    };
}

export function sendSocketMessage(message, ...args) {
    return (dispatch, getState) => {
        var state = getState();

        state.lobby.socket.emit(message, ...args);

        return dispatch(socketMessageSent(message));
    };
}

export function sendGameMessage(message, ...args) {
    return (dispatch, getState) => {
        var state = getState();

        if (state.games.socket) {
            state.games.socket.emit('game', message, ...args);
        }

        return dispatch(socketMessageSent(message));
    };
}

export function sendTypingMessage(isTyping) {
    return (dispatch, getState) => {
        var state = getState();

        if (state.games.socket) {
            state.games.socket.emit('playerTyping', isTyping);
        }

        return dispatch(socketMessageSent('playerTyping'));
    };
}

export function lobbyConnecting(socket) {
    return {
        type: 'LOBBY_CONNECTING',
        socket: socket
    };
}

export function lobbyConnected(socket) {
    return {
        type: 'LOBBY_CONNECTED',
        socket: socket
    };
}

export function lobbyDisconnected() {
    return {
        type: 'LOBBY_DISCONNECTED'
    };
}

export function lobbyReconnecting() {
    return {
        type: 'LOBBY_RECONNECTING'
    };
}

export function lobbyMessageReceived(message, ...args) {
    return {
        type: 'LOBBY_MESSAGE_RECEIVED',
        message: message,
        args
    };
}

export function authenticateSocket() {
    return (dispatch, getState) => {
        let state = getState();

        if (state.lobby.socket && state.auth.token) {
            state.lobby.socket.emit('authenticate', state.auth.token);
        }
    };
}

export function handoff(details) {
    return {
        type: 'HANDOFF_RECEIVED',
        details: details
    };
}

export function handoffReceived(details) {
    return (dispatch, getState) => {
        let url = '//' + details.address;
        let standardPorts = [80, 443];
        let state = getState();

        dispatch(handoff(details));

        if (details.port && !standardPorts.some((p) => p === details.port)) {
            url += ':' + details.port;
        }

        dispatch(actions.setAuthTokens(details.authToken, state.auth.refreshToken, details.user));

        if (state.games.socket && state.games.gameId !== details.gameId) {
            dispatch(actions.closeGameSocket());
        }

        dispatch(actions.connectGameSocket(url, details.name));
    };
}

export function nodeStatusReceived(status) {
    return {
        type: 'NODE_STATUS_RECEIVED',
        status: status
    };
}

export function responseTimeReceived(responseTime) {
    return {
        type: 'RESPONSE_TIME_RECEIVED',
        responseTime: responseTime
    };
}

const messages = [
    'newgame',
    'removegame',
    'updategame',
    'games',
    'users',
    'newuser',
    'userleft',
    'passworderror',
    'banner',
    'botaccess',
    'cleargamestate',
    'gameerror'
];

export function connectLobby() {
    return (dispatch, getState) => {
        let state = getState();

        if (state.lobby.socket && state.lobby.socket.connected) {
            return;
        }

        let queryString = state.auth.token ? 'token=' + state.auth.token + '&' : '';
        queryString += 'version=' + (import.meta.env.VERSION || '');

        let socket = io.connect(window.location.origin, {
            reconnection: true,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
            reconnectionAttempts: Infinity,
            query: queryString
        });

        dispatch(lobbyConnecting(socket));

        socket.on('connect', () => {
            dispatch(lobbyConnected());
        });

        socket.on('disconnect', () => {
            dispatch(lobbyDisconnected());
        });

        socket.on('reconnect', () => {
            dispatch(lobbyReconnecting());
        });

        for (const message of messages) {
            socket.on(message, (arg) => {
                dispatch(lobbyMessageReceived(message, arg));
            });
        }

        socket.on('gamestate', (game) => {
            state = getState();
            dispatch(
                lobbyMessageReceived(
                    'gamestate',
                    game,
                    state.account.user ? state.account.user.username : undefined
                )
            );
        });

        socket.on('handoff', (handoff) => {
            dispatch(handoffReceived(handoff));
        });

        socket.on('authfailed', () => {
            dispatch(actions.authenticate());
        });

        // the answer to playmatch for a league player who hasn't linked their Discord account. They
        // come back to the match (Discord.jsx).
        socket.on('linkdiscord', ({ url }) => {
            const question =
                'League players have to link their Discord account to Ashteki. ' +
                'Go to Discord now to approve it, then come back to your match?';
            if (confirm(question)) {
                window.location.assign(url);
            }
        });

        socket.on('nodestatus', (status) => {
            dispatch(nodeStatusReceived(status));
        });

        setInterval(() => {
            if (!getState().lobby.currentGame?.started) {
                const start = Date.now();

                // volatile, so the packet will be discarded if the socket is not connected
                socket.volatile.emit('ping', () => {
                    const latency = Date.now() - start;
                    dispatch(responseTimeReceived(latency));
                });
            }
        }, 10000);
    };
}
