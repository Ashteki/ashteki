const socketio = require('socket.io');
const jwt = require('jsonwebtoken');
const Sentry = require('@sentry/node');
const http = require('http');
const https = require('https');
const fs = require('fs');

const { detectBinary } = require('../util');
const logger = require('../log');
const GameSocket = require('./gamesocket');
const Game = require('../game/game');
const Socket = require('../socket');
const ConfigService = require('../services/ConfigService');
const version = require('../version').version || 'Local build';
const DummyUser = require('../models/DummyUser');
const GameStateWriter = require('./GameStateWriter');
const PlayerStateWriter = require('./PlayerStateWriter');
const StateDiffer = require('./StateDiffer');
const ReplayRecorder = require('./ReplayRecorder');
const NodeMonitor = require('./NodeMonitor');
const { UPDATE } = require('../replayFormat');

// how long a player who connects before their game has arrived is kept waiting for it
const GAME_WAIT_MS = 10 * 1000;
// the replay steps at which the lobby is sent the replay so far
const REPLAY_SAVE_TAGS = ['prepare', 'begin-turn', 'end'];

class GameServer {
    constructor() {
        this.configService = new ConfigService();

        const sentryDsn = process.env.SENTRY_DSN || this.configService.getValue('sentryDsn');

        if (sentryDsn) {
            Sentry.init({ dsn: sentryDsn, release: version });
        }

        this.games = {};
        // connections whose game has not arrived yet, with their timers (waitForGame)
        this.waitingSockets = new Map();
        // the replay of each game that keeps one
        this.replayRecorders = new WeakMap();
        // Set LOG_STATE_SIZE to log how big each game state update is
        this.logStateSize = !!process.env.LOG_STATE_SIZE;

        this.monitor = new NodeMonitor(() => Object.values(this.games));
        this.monitor.start();

        this.protocol = 'https';

        try {
            var privateKey = fs
                .readFileSync(this.configService.getValueForSection('gameNode', 'keyPath'))
                .toString();
            var certificate = fs
                .readFileSync(this.configService.getValueForSection('gameNode', 'certPath'))
                .toString();
        } catch (e) {
            this.protocol = 'http';
        }

        this.host =
            process.env.GAMENODE_HOST || this.configService.getValueForSection('gameNode', 'host');

        this.gameSocket = new GameSocket(this.configService, this.host, this.protocol, version);
        this.gameSocket.on('onStartGame', this.guarded('onStartGame'));
        this.gameSocket.on('onSpectator', this.guarded('onSpectator'));
        this.gameSocket.on('onGameSync', this.guarded('onGameSync'));
        this.gameSocket.on('onFailedConnect', this.guarded('onFailedConnect'));
        this.gameSocket.on('onCloseGame', this.guarded('onCloseGame'));
        this.gameSocket.on('onCardData', this.guarded('onCardData'));

        var server = undefined;

        if (!privateKey || !certificate) {
            server = http.createServer();
        } else {
            server = https.createServer({ key: privateKey, cert: certificate });
        }

        const nodeName = this.configService.getValueForSection('gameNode', 'name');
        const socketioPort = this.configService.getValueForSection('gameNode', 'socketioPort');

        server.listen(process.env.PORT || socketioPort, '0.0.0.0');

        let options = {
            // compress game states; small messages aren't worth the CPU
            perMessageDeflate: { threshold: 1024 },
            pingTimeout: 15000
        };

        const corsOrigin = this.configService.getValueForSection('gameNode', 'origin');
        if (corsOrigin) {
            options.cors = {
                origin: corsOrigin,
                methods: ['GET', 'POST'],
                // allowedHeaders: ["my-custom-header"],
                credentials: true
            };
        }

        options.path = '/' + (process.env.SERVER || nodeName) + '/socket.io';

        logger.info(
            `Listening on 0.0.0.0:${process.env.PORT || socketioPort}/${
                process.env.SERVER || nodeName
            }/socket.io`
        );

        this.io = new socketio.Server(server, options);
        this.io.use(this.handshake.bind(this));

        this.io.on('connection', this.guarded('onConnection'));

        setInterval(this.guarded('clearStaleAndFinishedGames'), 30 * 1000);
    }

    /**
     * Runs func, which is not a player's move (runAndCatchErrors has those). Nothing above it would
     * catch an error, which would end the node and every game on it.
     * @param {string} activity - what it is, for the log
     * @param {() => void} func
     */
    guard(activity, func) {
        try {
            this.watch(activity, func);
        } catch (err) {
            logger.error(`Error in ${activity}`, err);
            Sentry.captureException(err, { extra: { activity } });
        }
    }

    // Runs func with the monitor knowing what the node is doing (tests have no monitor)
    watch(activity, func) {
        return this.monitor ? this.monitor.run(activity, func) : func();
    }

    /**
     * @param {string} method - the name of one of this class's methods
     * @returns {Function} the method as an event handler that can't throw
     */
    guarded(method) {
        return (...args) => this.guard(method, () => this[method](...args));
    }

    debugDump() {
        const games = Object.values(this.games).map((game) => {
            const players = Object.values(game.playersAndSpectators).map((player) => {
                return {
                    name: player.name,
                    left: player.left,
                    disconnected: !!player.disconnectedAt,
                    id: player.id,
                    spectator: game.isSpectator(player)
                };
            });

            return {
                name: game.name,
                players: players,
                id: game.id,
                started: game.started,
                startedAt: game.startedAt
            };
        });

        return {
            games: games,
            gameCount: Object.values(this.games).length
        };
    }

    /**
     * @param {import("../game/game")} game
     * @param {Error} e
     */
    handleError(game, e) {
        logger.error(`Error in game ${game.id}`, e);

        let debugData = {};
        try {
            debugData = this.getDebugData(game, e);
        } catch (err) {
            // the error itself is still reported
            logger.error(`Could not write the state of game ${game.id}`, err);
        }

        Sentry.captureException(e, { extra: { extra: debugData } });
        if (game) {
            game.addMessage(
                'A Server error has occured processing your game state, apologies.  Your game may now be in an inconsistent state, or you may be able to continue.  The error has been logged.'
            );
        }
    }

    getDebugData(game, e) {
        const gameState = new GameStateWriter(game).getState();
        const debugData = {};

        if (e.message.includes('Maximum call stack')) {
            debugData.badSerializaton = detectBinary(gameState);
        } else {
            debugData.game = gameState;
            debugData.game.players = undefined;

            debugData.messages = game.getPlainTextLog();
            debugData.game.messages = undefined;

            for (const player of game.getPlayers()) {
                debugData[player.name] = new PlayerStateWriter(
                    player,
                    game.cardVisibility,
                    game.solo
                ).getState(player, game.activePlayer);
            }
        }

        return debugData;
    }

    /**
     * @param {import("../game/game")} game
     */
    closeGame(game) {
        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (player.socket) {
                player.socket.tIsClosing = true;
                player.socket.disconnect();
            }
        }

        this.removeGame(game);
        this.gameSocket.send('GAMECLOSED', { game: game.id });
    }

    clearStaleAndFinishedGames() {
        const timeout = 20 * 60 * 1000;

        const staleGames = Object.values(this.games).filter(
            (game) => game.isEmpty() && game.finishedAt && Date.now() - game.finishedAt > timeout
        );
        for (const game of staleGames) {
            this.closeInactiveGame(game, `closed finished game ${game.id} due to inactivity`);
        }

        const emptyGames = Object.values(this.games).filter((game) => game.isEmpty());
        for (const game of emptyGames) {
            this.closeInactiveGame(game, `closed empty game ${game.id}`);
        }
    }

    // Each step on its own, so that a broken game is still closed, and the others after it
    closeInactiveGame(game, message) {
        logger.info(message);
        this.guard(`logging closed game ${game.id}`, () =>
            logger.info(JSON.stringify(game.getSaveState()))
        );
        this.guard(`closing game ${game.id}`, () => this.closeGame(game));
    }

    /**
     * @param {import("../game/game")} game
     * @param {{ (): void }} func
     */
    runAndCatchErrors(game, func) {
        try {
            func();
        } catch (e) {
            this.handleError(game, e);

            this.sendGameState(game);
        }
    }

    /**
     * @param {string} username
     */
    findGameForUser(username) {
        return Object.values(this.games).find((game) => {
            const player = game.playersAndSpectators[username];

            if (!player || player.left) {
                return false;
            }

            return true;
        });
    }

    /**
     * @param {import("../game/game")} game
     */
    sendGameState(game) {
        for (const player of Object.values(game.getPlayersAndSpectators())) {
            if (player.left || player.disconnectedAt || !player.socket) {
                continue;
            }

            this.sendGameStateToPlayer(game, player);
        }

        // as well as the steps the engine saves itself (game.saveReplayState)
        if (game.saveReplay) {
            this.saveReplayState(game, UPDATE);
        }
    }

    /**
     * Sends the full state the first time, then only what changed since the last state this
     * socket received. A socket that didn't ask for deltas gets the full state every time.
     * @param {import("../game/game")} game
     * @param {import("../game/player")} player
     */
    sendGameStateToPlayer(game, player) {
        const socket = player.socket;
        const gameState = new GameStateWriter(game).getStateForPlayer(player);

        if (!socket.wantsDeltas) {
            socket.send('gamestate', gameState);
            return;
        }

        socket.stateDiffer ??= new StateDiffer();
        const update = socket.stateDiffer.next(game.id, gameState);
        if (!update) {
            return;
        }

        if (update.full) {
            socket.send('gamestate', update.full, update.seq);
        } else {
            socket.send('gamestatepatch', update.delta, update.seq);
        }

        if (this.logStateSize) {
            const sent = update.full ? update.size : JSON.stringify(update.delta).length;
            logger.info(
                `game ${game.id} state for ${player.name}: ${update.full ? 'full' : 'patch'} ` +
                    `${sent} bytes (full state ${update.size} bytes)`
            );
            if (update.full) {
                logger.info(`  by key: ${JSON.stringify(this.sizeByKey(update.full))}`);
            }
        }
    }

    /**
     * Sizes in bytes of the parts of a game state, to see what makes it big.
     */
    sizeByKey(state) {
        const sizes = {};
        for (const [key, value] of Object.entries(state)) {
            if (key === 'players') {
                for (const [name, player] of Object.entries(value || {})) {
                    for (const [playerKey, playerValue] of Object.entries(player)) {
                        if (playerKey === 'cardPiles') {
                            for (const [pile, cards] of Object.entries(playerValue)) {
                                sizes[`${name}.${pile}`] = JSON.stringify(cards).length;
                            }
                        } else {
                            sizes[`${name}.${playerKey}`] = JSON.stringify(playerValue).length;
                        }
                    }
                }
            } else {
                sizes[key] = JSON.stringify(value)?.length || 0;
            }
        }

        return Object.fromEntries(Object.entries(sizes).sort((a, b) => b[1] - a[1]));
    }

    /**
     * The client asks for this when it misses a delta.
     */
    onRequestGameState(socket) {
        const game = this.findGameForUser(socket.user.username);
        const player = game && game.playersAndSpectators[socket.user.username];
        if (!player || player.socket !== socket) {
            return;
        }

        socket.stateDiffer?.reset();
        this.sendGameStateToPlayer(game, player);
    }

    clearGameState(socket) {
        socket.stateDiffer?.reset();
        socket.send('cleargamestate');
    }

    sendPlayerTyped(game, username, isTyping) {
        for (const player of Object.values(game.getPlayers())) {
            if (
                player.left ||
                player.disconnectedAt ||
                !player.socket ||
                player.name === username // don't send to myself
            ) {
                continue;
            }

            player.socket.send('playertyping', username, isTyping);
        }
    }

    /**
     * @param {import("socket.io").Socket} socket
     * @param {() => void} next
     */
    handshake(socket, next) {
        if (socket.handshake.query.token && socket.handshake.query.token !== 'undefined') {
            jwt.verify(
                socket.handshake.query.token,
                this.configService.getValue('secret'),
                function (err, user) {
                    if (err) {
                        return;
                    }

                    socket.request.user = user;
                }
            );
        }

        next();
    }

    /**
     * @param {import("../game/game")} game
     * @param {string} reason
     * @param {import("../game/player")} winner
     */
    gameWon(game, reason, winner) {
        this.gameSocket.send('GAMEWIN', {
            game: game.getSaveState(),
            winner: winner.name,
            reason: reason
        });
    }

    /**
     * Adds a step to the game's replay. The replay goes to the lobby at the start of each
     * round and turn, so that a node that stops loses only the turn being played, and at the end.
     */
    saveReplayState(game, tag) {
        // called in the middle of a game step, which a replay must not break
        try {
            let recorder = this.replayRecorders.get(game);
            if (!recorder) {
                recorder = new ReplayRecorder(game.id);
                this.replayRecorders.set(game, recorder);
            }

            recorder.add(tag, new GameStateWriter(game).getStateForReplay());
        } catch (err) {
            logger.error(`Could not add ${tag} to the replay of game ${game.id}`, err);
            return;
        }

        if (REPLAY_SAVE_TAGS.includes(tag)) {
            this.sendReplay(game);
        }
    }

    // Sends the lobby the game's replay, if it has steps the lobby doesn't
    sendReplay(game) {
        const replay = this.replayRecorders?.get(game)?.pack();
        if (replay) {
            this.gameSocket.send('REPLAY', replay);
        }
    }

    removeGame(game) {
        delete this.games[game.id];
        game.stopTimer();
        this.guard(`sending the replay of game ${game.id}`, () => this.sendReplay(game));
    }

    /**
     * @param {import("../game/game")} game
     */
    rematch(game) {
        this.gameSocket.send('REMATCH', { game: game.getSaveState() });

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (player.left || player.disconnectedAt || !player.socket) {
                continue;
            }

            this.clearGameState(player.socket);
            player.socket.leaveChannel(game.id);
            player.left = true; // So they don't get game state sent after the /rematch command is issued
        }

        this.removeGame(game);
    }

    /**
     * @param {import("../pendinggame")} pendingGame
     */
    onStartGame(pendingGame) {
        try {
            this.startGame(pendingGame);
        } catch (err) {
            // the lobby and its players would wait for a game that can't be played
            this.games[pendingGame.id]?.stopTimer();
            delete this.games[pendingGame.id];
            this.gameSocket.send('GAMECLOSED', { game: pendingGame.id });
            throw err;
        }

        this.connectWaitingSockets();
    }

    startGame(pendingGame) {
        let game = new Game(pendingGame, { router: this, cardData: this.cardData });

        game.on('onTimeExpired', () => {
            this.guard(`time expired in game ${game.id}`, () => this.sendGameState(game));
        });
        this.games[pendingGame.id] = game;

        game.started = true;
        logger.info(`starting game: ${game.id}`);

        for (let player of Object.values(pendingGame.players)) {
            let playerName = player.name;
            logger.info(`game player: ${game.id} : ${playerName}`);
            game.setWins(playerName, player.wins);

            // rematch swap decks
            if (pendingGame.swap) {
                let otherPlayer = game.getOtherPlayer(player);
                if (otherPlayer) {
                    playerName = otherPlayer.name;
                }
            }

            game.selectDeck(playerName, player.deck);
        }

        game.initialise();
        if (pendingGame.rematch) {
            game.addAlert('info', 'The rematch is ready');
        }
    }

    /**
     * @param {import("../pendinggame")} pendingGame
     * @param {any} user
     */
    onSpectator(pendingGame, user) {
        const game = this.games[pendingGame.gameId];
        if (!game) {
            return;
        }

        game.watch('TBA', user);

        this.sendGameState(game);
        this.connectWaitingSockets();
    }

    onGameSync(callback) {
        const gameSummaries = [];
        for (const game of Object.values(this.games)) {
            // a broken game must not keep the others, or the node itself, from the lobby
            this.guard(`syncing game ${game.id}`, () => {
                const summary = game.getSummary(undefined, { fullData: true });
                summary.password = game.password;
                summary.pairing = game.pairing;
                gameSummaries.push(summary);
            });
        }

        logger.info(`syncing ${gameSummaries.length} games`);

        callback(gameSummaries);
    }

    /**
     * @param {string} gameId
     * @param {string} username
     */
    onFailedConnect(gameId, username) {
        logger.info(`failed connect: ${gameId} , ${username}`);

        const game = this.findGameForUser(username);
        if (!game || game.id !== gameId) {
            return;
        }

        game.failedConnect(username);

        if (game.isEmpty()) {
            this.removeGame(game);

            this.gameSocket.send('GAMECLOSED', { game: game.id });
        }

        this.sendGameState(game);
    }

    /**
     * @param {string} gameId
     */
    onCloseGame(gameId) {
        let game = this.games[gameId];
        if (!game) {
            return;
        }

        logger.info(`closing game: ${game.id}`);

        for (let player of Object.values(game.getPlayersAndSpectators())) {
            if (player.socket) {
                this.clearGameState(player.socket);
                player.socket.leaveChannel(game.id);
            }
        }

        this.removeGame(game);
        this.gameSocket.send('GAMECLOSED', { game: game.id });
    }

    onCardData(cardData) {
        this.cardData = cardData;
    }

    onConnection(ioSocket) {
        if (!ioSocket.request.user) {
            logger.info('socket connected with no user, disconnecting');
            ioSocket.disconnect();

            return;
        }

        let game = this.findGameForUser(ioSocket.request.user.username);
        if (!game) {
            this.waitForGame(ioSocket);
            return;
        }

        let socket = new Socket(ioSocket, { configService: this.configService });
        // The web client applies deltas and asks for them. Other clients (the mobile app) get the
        // full state on every update, in the format from before deltas: no sequence number.
        socket.wantsDeltas = ioSocket.handshake.query.deltas === '1';

        let player = game.playersAndSpectators[socket.user.username];
        if (!player) {
            return;
        }

        player.lobbyId = player.id;
        player.id = socket.id;
        player.connectionSucceeded = true;

        if (player.disconnectedAt) {
            logger.info(`user '${socket.user.username} reconnected to game ${game.id}`);
            game.reconnect(socket, player.name);
        }

        socket.joinChannel(game.id);

        player.socket = socket;

        if (!game.isSpectator(player) && !player.disconnectedAt) {
            game.addAlert('info', '{0} has connected to the game server', player);
        }

        this.sendGameState(game);

        socket.registerEvent('game', this.onGameMessage.bind(this));
        socket.registerEvent('playerTyping', this.onPlayerTyping.bind(this));
        socket.registerEvent('requestgamestate', this.onRequestGameState.bind(this));
        socket.on('disconnect', this.guarded('onSocketDisconnected'));
    }

    /**
     * The lobby sends a game here over Redis and its players over their own connections, both at
     * once, so a player can get here before the game. Disconnecting them would leave them in the
     * lobby: socket.io clients don't reconnect when it is the server that disconnects.
     */
    waitForGame(ioSocket) {
        const { username } = ioSocket.request.user;
        logger.info(`No game for ${username} yet, waiting for it`);

        const timer = setTimeout(() => {
            this.waitingSockets.delete(ioSocket);
            logger.info(`No game for ${username} disconnecting`);
            ioSocket.disconnect();
        }, GAME_WAIT_MS);
        this.waitingSockets.set(ioSocket, timer);

        ioSocket.once('disconnect', () => {
            clearTimeout(timer);
            this.waitingSockets.delete(ioSocket);
        });
    }

    // Connects the waiting players and spectators whose game is now here
    connectWaitingSockets() {
        for (const [ioSocket, timer] of [...this.waitingSockets]) {
            if (this.findGameForUser(ioSocket.request.user.username)) {
                clearTimeout(timer);
                this.waitingSockets.delete(ioSocket);
                this.guard('onConnection', () => this.onConnection(ioSocket));
            }
        }
    }

    onSocketDisconnected(socket, reason) {
        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            return;
        }

        logger.info(
            `user '${socket.user.username}' disconnected from a game ${game.id}: ${reason}`
        );

        let player = game.playersAndSpectators[socket.user.username];
        if (player.id !== socket.id) {
            return;
        }

        let isSpectator = player && player.isSpectator();

        game.disconnect(socket.user.username);

        if (!socket.tIsClosing) {
            if (game.isEmpty()) {
                this.removeGame(game);

                this.gameSocket.send('GAMECLOSED', { game: game.id });
            } else if (isSpectator) {
                this.gameSocket.send('PLAYERLEFT', {
                    gameId: game.id,
                    game: game.getSaveState(),
                    player: socket.user.username,
                    spectator: true
                });
            }
        }

        this.sendGameState(game);
    }

    onLeaveGame(socket) {
        logger.info(`leave game request: ${socket.user.username}`);

        let game = this.findGameForUser(socket.user.username);
        if (!game) {
            logger.error(`leave game - not found!: ${socket.user.username}`);
            return;
        }

        let player = game.playersAndSpectators[socket.user.username];
        let isSpectator = player.isSpectator();

        game.leave(socket.user.username);

        this.gameSocket.send('PLAYERLEFT', {
            gameId: game.id,
            game: game.getSaveState(),
            player: socket.user.username,
            spectator: isSpectator
        });

        this.clearGameState(socket);
        socket.leaveChannel(game.id);

        // Auto-leave dummy opponent
        if (game.solo && !isSpectator) {
            logger.info(`leave game - DummyUser Leave: ${game.id}`);
            if (game.newGameType === 'bot') {
                game.leave(DummyUser.BOT_USERNAME);
            } else {
                game.leave(DummyUser.CHIMERA_USERNAME);
            }
        }

        if (game.isEmpty()) {
            this.removeGame(game);
            logger.info(`user left game. isEmpty game closure: ${game.id}`);

            this.gameSocket.send('GAMECLOSED', { game: game.id });
        }

        this.sendGameState(game);
    }

    onGameMessage(socket, command, ...args) {
        let game = this.findGameForUser(socket.user.username);

        if (!game) {
            logger.error(`${command}: game not found for user ${socket.user.username}`);
            return;
        }

        if (command === 'leavegame') {
            return this.onLeaveGame(socket);
        }

        if (!game[command] || !(game[command] instanceof Function)) {
            return;
        }

        this.watch(`${command} by ${socket.user.username} in game ${game.id}`, () =>
            this.runAndCatchErrors(game, () => {
                game.stopClocks();

                game[command](socket.user.username, ...args);

                game.continue();

                this.sendGameState(game);
            })
        );
    }

    onPlayerTyping(socket, isTyping) {
        let game = this.findGameForUser(socket.user.username);

        if (!game) {
            return;
        }

        this.sendPlayerTyped(game, socket.user.username, isTyping);
    }
}

module.exports = GameServer;
