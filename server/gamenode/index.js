const GameServer = require('./gameserver.js');
const logger = require('../log.js');

// A failed Redis call that nothing waited for should not end the games on this node
// (by default Node exits on an unhandled rejection)
process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', reason);
});

// Sent by the host to stop the node: a deploy, a restart or a move to another machine. Without
// this it would end with nothing in the log.
for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => {
        logger.warn(`${signal} received, the node is stopping`);
        process.exit(0);
    });
}

new GameServer();
