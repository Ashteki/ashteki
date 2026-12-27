const logger = require('../log.js');
const { mainDb } = require('./db');
const { DELTAS, unpackReplay } = require('../replayFormat');

class ReplayService {
    // db is for tests
    constructor(configService, db) {
        this.replays = (db || mainDb(configService)).collection('replays');
        // the last save of each game with one under way
        this.saving = new Map();
    }

    /**
     * Saves a game's replay so far, in place of what was saved of it before. A game's saves are
     * made one at a time, as a bot's turns can be milliseconds apart and the last must win.
     * @param {{ gameId: string, steps: number, data: string }} replay - from ReplayRecorder.pack
     */
    save(replay) {
        const { gameId } = replay;
        const previous = this.saving.get(gameId) || Promise.resolve();
        const save = previous.catch(() => {}).then(() => this.write(replay));
        this.saving.set(gameId, save);
        const done = () => {
            if (this.saving.get(gameId) === save) {
                this.saving.delete(gameId);
            }
        };
        save.then(done, done);
        return save;
    }

    write({ gameId, steps, data }) {
        this.indexGames();
        return this.replays
            .updateOne(
                { gameId, format: DELTAS },
                { $set: { timeStamp: new Date(), steps, data: Buffer.from(data, 'base64') } },
                { upsert: true }
            )
            .catch((err) => {
                logger.error('Unable to save replay', err);
                throw new Error('Unable to save replay');
            });
    }

    /**
     * @returns {Promise<object>} the replay in either of the formats replayFormat.js describes: a
     * game saved before the deltas has a document per step, in the order they were saved
     */
    async getReplayForGame(gameId) {
        this.indexGames();
        try {
            const saved = await this.replays.find({ gameId }, { promoteBuffers: true }).toArray();
            const packed = saved.find((replay) => replay.format === DELTAS);
            return packed ? unpackReplay(packed.data) : saved;
        } catch (err) {
            logger.error('Unable to get replay', err);
            throw new Error('Unable to get replay');
        }
    }

    // Without it finding a game's replay reads the whole collection. Does nothing once it exists.
    indexGames() {
        if (!this.gamesIndexed) {
            this.gamesIndexed = true;
            this.replays.createIndex({ gameId: 1 }).catch((err) => {
                this.gamesIndexed = false;
                logger.error('Unable to index replays by game', err);
            });
        }
    }
}

module.exports = ReplayService;
