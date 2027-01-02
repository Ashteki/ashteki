const { mainDb } = require('./db');

// The years in review saved by server/scripts/game/yearReviews.js
class YearReviewService {
    // db is for tests
    constructor(configService, db) {
        this.reviews = (db || mainDb(configService)).collection('yearReviews');
    }

    /**
     * A player's year and the site's, each null if there is none
     * @returns {Promise<{ review: object, community: object }>}
     */
    async find(year, username) {
        const find = (name) =>
            this.reviews.findOne(
                { year, username: name },
                { projection: { _id: 0, year: 0, username: 0, generatedAt: 0 } }
            );
        const [review, community] = await Promise.all([find(username), find(null)]);

        return { review, community };
    }
}

module.exports = YearReviewService;
