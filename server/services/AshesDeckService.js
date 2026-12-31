const logger = require('../log.js');
const { mainDb, toObjectId } = require('./db');
const util = require('../util.js');
const DeckForge = require('./generator/deckForge.js');
const Carousel = require('./generator/carousel.js');
const { loadPrecons } = require('./PreconDataLoader.js');
const { isRestricted } = require('./ReleaseDates.js');

// limits on a deck's tags (see normalizeTags)
const MaxTags = 20;
const MaxTagLength = 30;

// Decks are read without the id of the deck they were copied from: they are sent to their owner and
// to games, and another user's deck id isn't theirs to know (see docs/published-decks.md)
const deckProjection = { 'copiedFrom.deckId': 0 };

class AshesDeckService {
    /**
     * Users' decks are in MongoDB. Precons come from the data/decks files, read once and kept in
     * memory. options.deckDirectory and options.now (a function returning a Date) are for tests.
     */
    constructor(configService, db, options = {}) {
        if (!db) {
            db = mainDb(configService);
        }

        this.decks = db.collection('decks');
        this.deckDirectory = options.deckDirectory;
        this.now = options.now || (() => new Date());
    }

    loadPreconData() {
        if (!this.preconData) {
            this.preconData = loadPrecons(this.deckDirectory).map((deck) =>
                Object.assign(this.getDeckProperties(deck, true), {
                    _id: String(deck.precon_id),
                    releaseDate: deck.releaseDate,
                    withdrawDate: deck.withdrawDate
                })
            );
        }

        return this.preconData;
    }

    /**
     * Copies of the precons that match `filter`, sorted by precon_id unless `sorted` is false.
     * Callers change the decks they get (the lobby adds card data), so the cache is never shared.
     * restricted depends on the date, so it is worked out on every call.
     */
    findPrecons(filter = () => true, sorted = true) {
        const now = this.now();
        let decks = this.loadPreconData().filter(filter);
        if (sorted) {
            decks = [...decks].sort((a, b) => a.precon_id - b.precon_id);
        }

        return decks.map((deck) => {
            const copy = structuredClone(deck);
            copy.restricted = isRestricted(deck, now);
            return copy;
        });
    }

    getById(id) {
        return this.decks
            .findOne({ _id: toObjectId(id) }, { projection: deckProjection })
            .catch((err) => {
                logger.error('Unable to fetch deck', err);
                throw new Error('Unable to fetch deck ' + id);
            });
    }

    getByAshesLiveUuid(id) {
        return this.decks.findOne({ ashesLiveUuid: id }).catch((err) => {
            logger.error('Unable to fetch deck', err);
            throw new Error('Unable to fetch deck ' + id);
        });
    }

    async getPreconDeckById(id) {
        return this.findPrecons((deck) => deck._id === String(id), false)[0] || null;
    }

    // the first chimera deck in file order
    async getChimeraDeck() {
        return this.findPrecons((deck) => deck.mode === 'chimera', false)[0] || null;
    }

    async getDragonbornDeck() {
        return this.findPrecons((deck) => deck.mode === 'dragonborn', false)[0] || null;
    }

    async getPreconDecks(preconGroup = 1) {
        return this.findPrecons((deck) => deck.precon_group === preconGroup);
    }

    async getAllPreconDecks() {
        return this.findPrecons();
    }

    async getPrecons() {
        return this.findPrecons((deck) => [1, 6].includes(deck.precon_group));
    }

    async findByUserName(userName, options, applyLimit = true) {
        this.indexOwners();
        let nameSearch = '';
        let pbSearch = '';
        let faveSearch = false;
        let tagSearch = '';
        let untaggedSearch = false;
        if (options && options.filter) {
            for (let filterObject of options.filter || []) {
                if (filterObject.name === 'name') {
                    nameSearch = filterObject.value;
                }
                if (filterObject.name === 'pb') {
                    pbSearch = filterObject.value;
                }
                if (filterObject.name === 'favourite') {
                    faveSearch = filterObject.value === 'true';
                }
                if (filterObject.name === 'tag' && typeof filterObject.value === 'string') {
                    tagSearch = filterObject.value;
                }
                if (filterObject.name === 'untagged') {
                    untaggedSearch = filterObject.value === 'true';
                }
            }
        }
        const isChimera = options && options.chimera;
        const searchFields = { username: userName };
        if (nameSearch !== '') {
            searchFields.name = { $regex: nameSearch, $options: 'i' };
        }
        if (pbSearch !== '') {
            searchFields['phoenixborn.id'] = { $regex: pbSearch, $options: 'i' };
        }
        if (faveSearch) {
            searchFields['favourite'] = true;
        }
        if (tagSearch !== '') {
            searchFields.tags = tagSearch;
        }
        if (untaggedSearch) {
            searchFields['tags.0'] = { $exists: false };
        }
        if (isChimera) {
            searchFields.mode = 'chimera';
        } else {
            searchFields.mode = { $ne: 'chimera' };
        }

        return await this.decks.find(searchFields, { projection: deckProjection }).toArray();
    }

    /**
     * Every deck the user owns (chimera decks too), as stored, newest first. For looking into
     * deck bug reports. nameSearch, if given, matches part of the deck name, ignoring case.
     */
    findAllByUserName(userName, nameSearch) {
        this.indexOwners();
        const query = { username: userName };
        if (nameSearch) {
            const escaped = nameSearch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            query.name = { $regex: escaped, $options: 'i' };
        }

        return this.decks.find(query, { sort: { lastUpdated: -1 } }).toArray();
    }

    /**
     * How many of the user's decks (not chimera decks) there are in all, untagged and favourite,
     * and how many have each tag, the tags in alphabetical order.
     */
    async getTagCounts(userName) {
        this.indexOwners();
        const userDecks = { username: userName, mode: { $ne: 'chimera' } };
        const [rows, total, untagged, favourites] = await Promise.all([
            this.decks
                .aggregate([
                    { $match: userDecks },
                    { $unwind: '$tags' },
                    { $group: { _id: '$tags', count: { $sum: 1 } } }
                ])
                .toArray(),
            this.decks.countDocuments(userDecks),
            this.decks.countDocuments({ ...userDecks, 'tags.0': { $exists: false } }),
            this.decks.countDocuments({ ...userDecks, favourite: true })
        ]);
        const tags = rows
            .map((row) => ({ name: row._id, count: row.count }))
            .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

        return { total, untagged, favourites, tags };
    }

    /**
     * Replaces a deck's tags. Unlike update, this leaves lastUpdated alone, so tagging a deck
     * doesn't move it in the deck list.
     */
    setTags(id, tags) {
        return this.decks.updateOne(
            { _id: toObjectId(id) },
            { $set: { tags: AshesDeckService.normalizeTags(tags) } }
        );
    }

    /**
     * Saves a new deck. share is the snapshot it was copied from, if it was: the deck keeps a record
     * of it (copiedFrom), which update leaves alone. The record has the deck and user as well as the
     * shareId because the snapshot can be deleted.
     */
    async create(deck, share) {
        const properties = this.getDeckProperties(deck);
        if (share) {
            properties.copiedFrom = { shareId: share.shareId, deckId: share.deckId };
            if (!share.anonymous) {
                properties.copiedFrom.username = share.username;
            }
        }

        // insertOne gives properties its _id
        await this.decks.insertOne(properties);

        if (share) {
            // as deckProjection does
            const copiedFrom = { ...properties.copiedFrom };
            delete copiedFrom.deckId;
            return { ...properties, copiedFrom };
        }

        return properties;
    }

    // Where a deck was copied from, with the deckId that getById leaves out. For the server only.
    async getCopiedFrom(id) {
        const deck = await this.decks.findOne(
            { _id: toObjectId(id) },
            { projection: { copiedFrom: 1 } }
        );

        return deck?.copiedFrom;
    }

    /**
     * The players with copies of the given decks: [{ deckId, username, latest }], one for each deck
     * and player, latest being when they last copied it.
     */
    async findCopiers(deckIds) {
        this.indexCopies();
        const rows = await this.decks
            .aggregate([
                { $match: { 'copiedFrom.deckId': { $in: deckIds } } },
                {
                    $group: {
                        _id: { deckId: '$copiedFrom.deckId', username: '$username' },
                        latest: { $max: '$created' }
                    }
                }
            ])
            .toArray();

        return rows.map((row) => ({ ...row._id, latest: row.latest }));
    }

    // Whether a player (or anyone other than the owner, without one) has a copy of the snapshot
    async hasCopy(share, username) {
        const copy = await this.decks.findOne(
            {
                'copiedFrom.deckId': share.deckId,
                'copiedFrom.shareId': share.shareId,
                username: username || { $ne: share.username }
            },
            { projection: { _id: 1 } }
        );

        return !!copy;
    }

    // Takes the original owner's name off the copies of a deck
    hideCopiedOwner(deckId) {
        return this.decks.updateMany(
            { 'copiedFrom.deckId': String(deckId) },
            { $unset: { 'copiedFrom.username': '' } }
        );
    }

    // Few decks are copies, and the public list looks for them on each request. Created on first
    // use; creating an index that exists does nothing.
    indexCopies() {
        if (!this.copiesIndexed) {
            this.copiesIndexed = true;
            this.decks.createIndex({ 'copiedFrom.deckId': 1 }, { sparse: true }).catch((err) => {
                this.copiesIndexed = false;
                logger.error('Unable to index copied decks', err);
            });
        }
    }

    // Without it, finding a user's decks reads the whole collection. Does nothing once it exists.
    indexOwners() {
        if (!this.ownersIndexed) {
            this.ownersIndexed = true;
            this.decks.createIndex({ username: 1 }).catch((err) => {
                this.ownersIndexed = false;
                logger.error('Unable to index decks by user', err);
            });
        }
    }

    async import(user, deck, resync = false) {
        // an update names the deck to overwrite, which has to be the user's own
        const existing = resync ? await this.getById(deck.id) : null;
        if (resync && (!existing || existing.username !== user.username)) {
            throw new Error('No such deck');
        }

        let deckResponse = await this.getAshesLiveDeck(deck, resync);

        let newDeck = this.parseAshesLiveDeckResponse(user, deckResponse);
        newDeck.ashesLiveUuid = deck.uuid;
        newDeck.ashesDb = deck.ashesDb;

        // is this an update
        let response;
        if (resync) {
            // update the deck data
            newDeck.cards = this.keepFirstFive(existing.cards, newDeck.cards);
            response = Object.assign(existing, newDeck);
            // save the deck
            await this.update(response);
        } else {
            response = await this.create(newDeck);
        }

        return this.getById(response._id);
    }

    // The first five is chosen here, not on ashes.live, so an update from there keeps the marks of
    // the cards that are still in the deck
    keepFirstFive(oldCards, newCards) {
        const firstFive = new Set((oldCards || []).filter((c) => c.ff).map((c) => c.id));
        return newCards.map((c) => (firstFive.has(c.id) ? { ...c, ff: true } : c));
    }

    async link(user, data) {
        // is this an update
        let response;
        // update the deck data
        response = await this.getById(data.id);
        response.ashesLiveUuid = data.uuid;
        // save the deck
        this.update(response);

        return this.getById(response._id);
    }

    async getAshesLiveDeck(deck, resync) {
        try {
            // get by uuid (private share, or snapshot)
            let domain = deck.ashesDb ? 'apiasheslive.plaidhatgames.com' : 'api.ashes.live';
            let response = await util.httpRequest(`https://${domain}/v2/decks/shared/${deck.uuid}`);

            if (response[0] === '<') {
                logger.error('Deck failed to import: %s %s', deck.uuid, response);

                throw new Error('Invalid response from api. Please try again later.');
            }

            let deckResponse = JSON.parse(response);

            if (resync && deckResponse.is_snapshot && deckResponse.source_id) {
                const sourceDeckId = deckResponse.source_id;
                // get latest published deck by deck id
                response = await util.httpRequest(`https://${domain}/v2/decks/${sourceDeckId}`);

                if (response[0] === '<') {
                    logger.error('Deck failed to import by id: %s %s', sourceDeckId, response);

                    throw new Error('Invalid response from api. Please try again later.');
                }

                deckResponse = JSON.parse(response).deck;
            }

            if (!deckResponse || !deckResponse.cards) {
                throw new Error('Invalid response from Api - no cards. Please try again later.');
            }

            return deckResponse;
        } catch (error) {
            logger.error(`Unable to import deck ${deck.uuid}`, error);

            throw new Error('Invalid response from Api. Please try again later.');
        }
    }

    parseAshesLiveDeckResponse(user, ashesLiveDeck) {
        return {
            username: user.username,
            name: ashesLiveDeck.title,
            phoenixborn: [
                {
                    id: ashesLiveDeck.phoenixborn.stub,
                    count: 1
                }
            ],
            dicepool: ashesLiveDeck.dice.map((d) => ({ magic: d.name, count: d.count })),
            cards: ashesLiveDeck.cards.map((c) => ({ id: c.stub, count: c.count })),
            conjurations: ashesLiveDeck.conjurations.map((c) => ({ id: c.stub, count: c.count })),
            notes: ashesLiveDeck.description,
            ashesLiveModified: ashesLiveDeck.modified
        };
    }

    getDeckProperties(deck, isPrecon) {
        let properties = {
            mode: deck.mode,
            name: deck.deckName || deck.name,
            format: deck.format,
            phoenixborn: deck.phoenixborn,
            ultimate: deck.ultimate,
            behaviour: deck.behaviour,
            dicepool: deck.dicepool,
            cards: deck.cards,
            conjurations: deck.conjurations,
            notes: deck.notes,
            lastUpdated: new Date(),
            created: new Date(),
            ashesLiveUuid: deck.ashesLiveUuid,
            ashesLiveModified: deck.ashesLiveModified,
            ashesDb: deck.ashesDb
        };
        if (isPrecon) {
            properties = Object.assign(properties, {
                precon_id: deck.precon_id,
                precon_group: deck.preconGroup,
                precon_set: deck.precon_set,
                groupName: deck.groupName,
                premium: deck.premium,
                listClass: deck.listClass,
                restricted: deck.restricted
            });
        } else {
            properties = Object.assign(properties, {
                username: deck.username,
                tags: AshesDeckService.normalizeTags(deck.tags)
            });
        }
        return properties;
    }

    update(deck) {
        let properties = {
            name: deck.deckName || deck.name,
            phoenixborn: deck.phoenixborn,
            ultimate: deck.ultimate,
            behaviour: deck.behaviour,
            dicepool: deck.dicepool,
            cards: deck.cards,
            conjurations: deck.conjurations,
            notes: deck.notes,
            ashesLiveUuid: deck.ashesLiveUuid,
            ashesLiveModified: deck.ashesLiveModified,
            favourite: deck.favourite,
            lastUpdated: new Date()
        };

        return this.decks.updateOne({ _id: toObjectId(deck.id || deck._id) }, { $set: properties });
    }

    delete(id) {
        return this.decks.deleteOne({ _id: toObjectId(id) });
    }

    async getNumDecksForUser(username, options) {
        const userDecks = await this.findByUserName(username, options, false);
        //todo: handle options
        return userDecks ? userDecks.length : 0;
    }

    async getRandomChoice(user, deckType) {
        // this should choose a deck for the player
        let decks = [];
        switch (deckType) {
            case 0:
                // get my decks and choose one
                decks = await this.findByUserName(user.username, null, false);

                break;
            default:
                // get precondecks then choose one
                decks = await this.getPreconDecks(deckType);
                break;
        }
        decks = decks.filter((d) => !d.restricted);
        const i = Math.floor(Math.random() * decks.length);
        return decks[i];
    }

    getRandomDeck(cards) {
        // get a carousel dice spread
        const caro = new Carousel().getCarousel();
        console.log(
            'carousel: ' + caro.pb.name + ' (' + caro.dice.map((dObj) => dObj.magic).join(',') + ')'
        );

        const deck = new DeckForge(cards).createDeck(caro.pb.stub, caro.dice);
        deck.name = 'Feeling Lucky';
        return deck;
    }

    getCoalOffDeck(cards) {
        // get a carousel definition
        const caro = new Carousel().getCoalOff();
        console.log(
            'carousel: ' + caro.pb.name + ' (' + caro.dice.map((dObj) => dObj.magic).join(',') + ')'
        );

        const deck = new DeckForge(cards).createDeck('coal-roarkwin', caro.dice, {
            maxCardCount: 1,
            noExtras: true
        });
        deck.name = 'Coal Off!';
        return deck;
    }
}

/**
 * A deck's tags as they are saved: strings, trimmed, with each run of spaces made one, at most
 * MaxTagLength characters, without blanks or repeats (ignoring case: the first spelling stays),
 * and at most MaxTags of them. Anything that isn't an array of strings gives no tags.
 */
AshesDeckService.normalizeTags = function (tags) {
    if (!Array.isArray(tags)) {
        return [];
    }

    const result = [];
    const seen = new Set();
    for (const tag of tags) {
        if (typeof tag !== 'string') {
            continue;
        }

        const name = tag.trim().replace(/\s+/g, ' ').slice(0, MaxTagLength).trim();
        const key = name.toLowerCase();
        if (name && !seen.has(key) && result.length < MaxTags) {
            seen.add(key);
            result.push(name);
        }
    }

    return result;
};

module.exports = AshesDeckService;
