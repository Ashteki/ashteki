const crypto = require('crypto');
const logger = require('../log.js');
const { mainDb } = require('./db');

// The parts of a deck a share copies: the list and the description (stored as notes), not the
// favourite, tags or links to other sites
const listFields = [
    'name',
    'mode',
    'phoenixborn',
    'cards',
    'conjurations',
    'dicepool',
    'ultimate',
    'behaviour',
    'notes'
];

// how far back use counts towards the "popular" order
const PopularDays = 60;

// how long a pinned deck stays on the home screen
const PinDays = 7;

/**
 * Shared decks are snapshots: sharing copies the deck's list and description into the sharedDecks
 * collection under a random shareId, and the link shows that copy whatever happens to the deck afterwards.
 *
 * A snapshot can also be published, to the list of decks everyone can see (docs/published-decks.md):
 * - published: when it was. A deck's latest published snapshot is the one listed.
 * - withdrawn: when its owner withdrew it. It is no longer listed, and only its owner and the players
 *   who use it can see it (PublishedDeckService).
 * - anonymous: its owner's name isn't shown. username stays, to know whose it is.
 * - pinnedUntil: a deck manager chose it for the home screen until then. One snapshot at a time has it.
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
        // a deck without a description can have it empty or not at all
        const text = (list, field) =>
            JSON.stringify(field === 'notes' ? list.notes || '' : list[field]);

        return listFields.every((field) => text(a, field) === text(b, field));
    }

    /**
     * A snapshot of the deck as it is now. If the deck's latest snapshot has the same list and
     * description, that one is returned instead of making another, unless it was withdrawn: its link is for few.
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
        return this.shared.updateOne(
            { shareId: shareId },
            { $set: { withdrawn: this.now() }, $unset: { pinnedUntil: '' } }
        );
    }

    // Puts a snapshot on the home screen for a week, in place of any other. Gives the time it ends.
    async pin(shareId) {
        const pinnedUntil = new Date(this.now().getTime() + PinDays * 24 * 60 * 60 * 1000);
        await this.shared.updateOne({ shareId: shareId }, { $set: { pinnedUntil } });
        await this.shared.updateMany(
            { shareId: { $ne: shareId }, pinnedUntil: { $exists: true } },
            { $unset: { pinnedUntil: '' } }
        );

        return pinnedUntil;
    }

    unpin(shareId) {
        return this.shared.updateOne({ shareId: shareId }, { $unset: { pinnedUntil: '' } });
    }

    isPinned(share) {
        return !!share.pinnedUntil && share.pinnedUntil > this.now();
    }

    // The snapshot that is pinned now, or null
    findPinned() {
        return this.shared.findOne(
            { pinnedUntil: { $gt: this.now() } },
            { sort: { pinnedUntil: -1 } }
        );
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

    findByShareIds(shareIds) {
        return this.shared.find({ shareId: { $in: shareIds } }).toArray();
    }

    // Every snapshot of the decks that was ever published, withdrawn or not
    findVersions(deckIds) {
        return this.shared
            .find(
                { deckId: { $in: deckIds }, published: { $exists: true } },
                { projection: { shareId: 1, deckId: 1 } }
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
     * Puts listed snapshots in order, giving [{ share, players, copies, games, likes }]: how many
     * players, not counting the owner, copied or played the deck (players) and copied it (copies), and
     * how many games they played with it. sort is 'newest', 'liked' (most likes), 'alltime' (most
     * players) or 'popular' (most players lately, and only recent use is counted). Equal ones are newest
     * first. likes is a Map of each deck's likes by deckId.
     * users is what PublishedDeckService.findUsers returns; a player can be in it more than once.
     */
    static rank(shares, users, likes, sort, now) {
        const from = sort === 'popular' ? now - PopularDays * 24 * 60 * 60 * 1000 : 0;
        const uses = new Map(
            shares.map((share) => [
                share.deckId,
                { owner: share.username, players: new Set(), copiers: new Set(), games: new Set() }
            ])
        );
        for (const { deckId, username, latest, copied, games = [] } of users) {
            const use = uses.get(deckId);
            if (!use || username === use.owner || !(latest >= from)) {
                continue;
            }

            use.players.add(username);
            if (copied) {
                use.copiers.add(username);
            }
            // a set, as two of the players may have used the deck in the same game
            games
                .filter((game) => game.startedAt >= from)
                .forEach((game) => use.games.add(String(game.id)));
        }

        const score = (entry) => {
            switch (sort) {
                case 'newest':
                    return 0;
                case 'liked':
                    return entry.likes;
                default:
                    return entry.players;
            }
        };

        return shares
            .map((share) => {
                const use = uses.get(share.deckId);
                return {
                    share,
                    players: use.players.size,
                    copies: use.copiers.size,
                    games: use.games.size,
                    likes: likes.get(share.deckId) || 0
                };
            })
            .sort((a, b) => score(b) - score(a) || b.share.published - a.share.published);
    }
}

module.exports = SharedDeckService;
