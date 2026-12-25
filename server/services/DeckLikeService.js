const logger = require('../log.js');
const { mainDb } = require('./db');

/**
 * Players' likes of published decks (docs/published-decks.md), in the deckLikes collection:
 * { deckId, shareId, username, liked }. A player has one like for a deck, for the version (shareId)
 * they liked last, which they can go on playing whatever the owner does.
 */
class DeckLikeService {
    // db and options.now are for tests
    constructor(configService, db, options = {}) {
        this.likes = (db || mainDb(configService)).collection('deckLikes');
        this.now = options.now || (() => new Date());
    }

    async like(share, username) {
        this.index();
        await this.likes.updateOne(
            { deckId: share.deckId, username: username },
            { $set: { shareId: share.shareId, liked: this.now() } },
            { upsert: true }
        );
    }

    unlike(share, username) {
        return this.likes.deleteOne({
            deckId: share.deckId,
            username: username,
            shareId: share.shareId
        });
    }

    // Whether the player (or anyone, without one) likes this version of the deck
    async isLiked(share, username) {
        const query = { deckId: share.deckId, shareId: share.shareId };
        if (username) {
            query.username = username;
        }

        return !!(await this.likes.findOne(query, { projection: { _id: 1 } }));
    }

    // The player's likes, newest first
    findByUserName(username) {
        this.index();
        return this.likes.find({ username: username }, { sort: { liked: -1 } }).toArray();
    }

    // How many players like each of the decks, any version of it: a Map by deckId
    async count(deckIds) {
        this.index();
        const rows = await this.likes
            .aggregate([
                { $match: { deckId: { $in: deckIds } } },
                { $group: { _id: '$deckId', likes: { $sum: 1 } } }
            ])
            .toArray();

        return new Map(rows.map((row) => [row._id, row.likes]));
    }

    deleteByDeckId(deckId) {
        return this.likes.deleteMany({ deckId: deckId });
    }

    // Created on first use. The unique one keeps two clicks at once from making two likes.
    index() {
        if (!this.indexed) {
            this.indexed = true;
            Promise.all([
                this.likes.createIndex({ deckId: 1, username: 1 }, { unique: true }),
                this.likes.createIndex({ username: 1 })
            ]).catch((err) => {
                this.indexed = false;
                logger.error('Unable to index deck likes', err);
            });
        }
    }
}

module.exports = DeckLikeService;
