const crypto = require('crypto');
const logger = require('../log.js');
const { mainDb } = require('./db');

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

// how far back copies count towards the "popular" order
const PopularDays = 60;

/**
 * Shared decks are snapshots: sharing copies the deck's list into the sharedDecks collection under
 * a random shareId, and the link shows that copy whatever happens to the deck afterwards.
 *
 * A snapshot can also be published, to the list of decks everyone can see (docs/published-decks.md):
 * - published: when it was. A deck's latest published snapshot is the one listed.
 * - withdrawn: when its owner withdrew it. It is no longer listed, and only its owner and the players
 *   who copied it can see it.
 * - anonymous: its owner's name isn't shown. username stays, to know whose it is.
 * - copiedFrom: where the deck itself was copied from, if it was.
 */
class SharedDeckService {
    constructor(configService, db, options = {}) {
        if (!db) {
            db = mainDb(configService);
        }

        this.shared = db.collection('sharedDecks');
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
     * one is returned instead of making another, unless it was withdrawn: its link is for few.
     */
    async share(deck) {
        const deckId = String(deck._id);
        const list = SharedDeckService.listOf(deck);
        const latest = await this.shared.findOne({ deckId: deckId }, { sort: { shared: -1 } });
        if (latest && !latest.withdrawn && SharedDeckService.sameList(latest, list)) {
            return latest;
        }

        const share = Object.assign(list, {
            shareId: this.newId(),
            deckId: deckId,
            username: deck.username,
            shared: this.now()
        });
        await this.shared.insertOne(share);

        return share;
    }

    getByShareId(shareId) {
        return this.shared.findOne({ shareId: shareId }).catch((err) => {
            logger.error('Unable to fetch shared deck', err);
            throw new Error('Unable to fetch shared deck ' + shareId);
        });
    }

    // The deck's snapshots, newest first
    findByDeckId(deckId) {
        return this.shared.find({ deckId: String(deckId) }, { sort: { shared: -1 } }).toArray();
    }

    delete(shareId) {
        return this.shared.deleteOne({ shareId: shareId });
    }

    // Lists a snapshot in the published decks, in place of the deck's one listed before, if any
    publish(shareId, copiedFrom) {
        const properties = { published: this.now() };
        if (copiedFrom) {
            properties.copiedFrom = copiedFrom;
        }

        return this.shared.updateOne(
            { shareId: shareId },
            { $set: properties, $unset: { withdrawn: '', anonymous: '' } }
        );
    }

    withdraw(shareId) {
        return this.shared.updateOne({ shareId: shareId }, { $set: { withdrawn: this.now() } });
    }

    // A deck's published snapshots that aren't withdrawn, the listed one first
    findPublishedByDeckId(deckId) {
        return this.shared
            .find(
                {
                    deckId: String(deckId),
                    published: { $exists: true },
                    withdrawn: { $exists: false }
                },
                { sort: { published: -1 } }
            )
            .toArray();
    }

    // The listed snapshot of each published deck, newest first
    async findListed() {
        const published = await this.shared
            .find(
                { published: { $exists: true }, withdrawn: { $exists: false } },
                { sort: { published: -1 } }
            )
            .toArray();
        const decks = new Set();

        return published.filter((share) => {
            const isLatest = !decks.has(share.deckId);
            decks.add(share.deckId);
            return isLatest;
        });
    }

    /**
     * Takes the owner's name off a withdrawn deck: its withdrawn snapshots, and the published decks
     * that say they are based on it.
     */
    async hideOwner(deckId) {
        await this.shared.updateMany(
            { deckId: String(deckId), withdrawn: { $exists: true } },
            { $set: { anonymous: true } }
        );
        await this.shared.updateMany(
            { 'copiedFrom.deckId': String(deckId) },
            { $unset: { 'copiedFrom.username': '' } }
        );
    }

    /**
     * Puts listed snapshots in order, giving [{ share, copies }]: the number of players, not
     * counting the owner, who have a copy of the deck. sort is 'newest', 'alltime' (most copies) or
     * 'popular' (most copies made lately, and only those are counted). Equal ones are newest first.
     * copiers is what AshesDeckService.findCopiers returns.
     */
    static rank(shares, copiers, sort, now) {
        const from = sort === 'popular' ? now - PopularDays * 24 * 60 * 60 * 1000 : 0;
        const counts = new Map(shares.map((share) => [share.deckId, 0]));
        const owners = new Map(shares.map((share) => [share.deckId, share.username]));
        for (const { deckId, username, latest } of copiers) {
            if (counts.has(deckId) && username !== owners.get(deckId) && latest >= from) {
                counts.set(deckId, counts.get(deckId) + 1);
            }
        }

        return shares
            .map((share) => ({ share, copies: counts.get(share.deckId) }))
            .sort(
                (a, b) =>
                    (sort === 'newest' ? 0 : b.copies - a.copies) ||
                    b.share.published - a.share.published
            );
    }
}

module.exports = SharedDeckService;
