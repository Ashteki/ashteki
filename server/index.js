const LobbyServer = require('./lobbyserver.js');
const Lobby = require('./lobby.js');
const UserService = require('./services/AshesUserService');
const ConfigService = require('./services/ConfigService');
const configService = new ConfigService();
const express = require('express');
const http = require('http');
const logger = require('./log.js');
const tournaments = require('./tournaments');

// A failed database or Redis call that nothing waited for should not end the lobby
// (by default Node exits on an unhandled rejection)
process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', reason);
});

async function runServer() {
    const app = express();
    const httpServer = http.createServer(app);

    let options = { configService: configService };
    options.userService = new UserService(options.configService);

    // the lobby comes first so that the API (/api/status) can use it
    let lobby = new Lobby(httpServer, options);
    options.lobby = lobby;
    let lobbyServer = new LobbyServer(process.env.NODE_ENV !== 'production', app);
    lobbyServer.init(options);

    // pre-load card/deck data
    await lobby.init();
    lobby.getLeagueSync().start();
    tournaments().startMemberChecks();

    // a deploy stops the lobby: keep the games that have not started for the next one
    let shuttingDown = false;
    const shutdown = async (signal) => {
        if (shuttingDown) {
            return;
        }

        shuttingDown = true;
        logger.info(`${signal} received, saving pending games`);
        try {
            const saved = await Promise.race([
                lobby.savePendingGames(),
                new Promise((resolve, reject) =>
                    setTimeout(() => reject(new Error('timed out')), 5000)
                )
            ]);
            logger.info(`saved ${saved} pending game(s)`);
        } catch (err) {
            logger.error('Could not save the pending games', err);
        }

        process.exit(0);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    let port = process.env.PORT || configService.getValueForSection('lobby', 'port') || 4000;

    httpServer.listen(port, () => {
        logger.info(`NODE_ENV=${process.env.NODE_ENV}`);
        logger.info(
            `==> ?? Listening on port ${port}. Open up http://localhost:${port}/ in your browser.`
        );
    });
}

module.exports = runServer;
