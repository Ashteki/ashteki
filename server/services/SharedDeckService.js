const crypto = require('crypto');
const monk = require('monk');

const logger = require('../log.js');

// The parts of a deck a share copies: the list, not the notes, favourite or links to other sites
const listFields = [
    'name',
    'mode',
    'phoenixborn',
    'cards',
    'conjurations',
    'dicepool',
    'ultimate',
    'behaviour'
];

/**
 * Shared decks are snapshots: sharing copies the deck's list into the sharedDecks collection under
 * a random shareId, and the link shows that copy whatever happens to the deck afterwards.
 */
class SharedDeckService {
    constructor(configService, db, options = {}) {
        if (!db) {
            const mongoUrl = process.env.MONGO_URL || configService.getValue('mongo');
            db = monk(mongoUrl);
        }

        this.shared = db.get('sharedDecks');
        this.now = options.now || (() => new Date());
        this.newId = options.newId || (() => crypto.randomUUID());
    }

    static listOf(deck) {
        const list = {};
        for (const field of listFields) {
            if (deck[field] !== undefined) {
                list[field] = deck[field];
            }
        }

        return list;
    }

    static sameList(a, b) {
        return listFields.every((field) => JSON.stringify(a[field]) === JSON.stringify(b[field]));
    }

    /**
     * A snapshot of the deck as it is now. If the deck's latest snapshot has the same list, that
     * one is returned instead of making another.
     */
    async share(deck) {
        const deckId = String(deck._id);
        const list = SharedDeckService.listOf(deck);
        const [latest] = await this.shared.find(
            { deckId: deckId },
            { sort: { shared: -1 }, limit: 1 }
        );
        if (latest && SharedDeckService.sameList(latest, list)) {
            return latest;
        }

        return this.shared.insert(
            Object.assign(list, {
                shareId: this.newId(),
                deckId: deckId,
                username: deck.username,
                shared: this.now()
            })
        );
    }

    getByShareId(shareId) {
        return this.shared.findOne({ shareId: shareId }).catch((err) => {
            logger.error('Unable to fetch shared deck', err);
            throw new Error('Unable to fetch shared deck ' + shareId);
        });
    }

    // The deck's snapshots, newest first
    findByDeckId(deckId) {
        return this.shared.find({ deckId: String(deckId) }, { sort: { shared: -1 } });
    }

    delete(shareId) {
        return this.shared.remove({ shareId: shareId });
    }
}

module.exports = SharedDeckService;
