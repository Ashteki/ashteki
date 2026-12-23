const logger = require('../log.js');
const { mainDb } = require('./db');

class ReplayService {
    constructor(configService) {
        this.replays = mainDb(configService).collection('replays');
    }

    save(username, state, tag) {
        const replay = {
            gameId: state.id,
            timeStamp: new Date(),
            username: username,
            state: state,
            tag: tag
        };

        return this.replays
            .insertOne(replay)
            .then(() => replay)
            .catch((err) => {
                logger.error('Unable to save replay state', err);
                throw new Error('Unable to save replay state');
            });
    }

    getReplayForGame(gameId) {
        const findSpec = {
            gameId: gameId
        };

        return this.replays
            .find(findSpec)
            .toArray()
            .catch((err) => {
                logger.error('Unable to get replay', err);
                throw new Error('Unable to get replay');
            });
    }
}

module.exports = ReplayService;
