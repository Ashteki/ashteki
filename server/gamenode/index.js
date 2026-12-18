const GameServer = require('./gameserver.js');
const logger = require('../log.js');

// A failed Redis call that nothing waited for should not end the games on this node
// (by default Node exits on an unhandled rejection)
process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', reason);
});

new GameServer();
