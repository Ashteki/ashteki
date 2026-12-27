const decks = require('../../../server/api/decks');
const AshesDeckService = require('../../../server/services/AshesDeckService');
const DeckLikeService = require('../../../server/services/DeckLikeService');
const SharedDeckService = require('../../../server/services/SharedDeckService');

const day = 24 * 60 * 60 * 1000;

function getPath(doc, path) {
    return path.split('.').reduce((value, key) => value?.[key], doc);
}

function matches(doc, query) {
    return Object.entries(query).every(([path, wanted]) => {
        const value = getPath(doc, path);
        if (wanted === null || typeof wanted !== 'object') {
            return value === wanted;
        }

        return Object.entries(wanted).every(([operator, operand]) => {
            switch (operator) {
                case '$exists':
                    return (value !== undefined) === operand;
                case '$gt':
                    return value > operand;
                case '$ne':
                    return value !== operand;
                case '$in':
                    return operand.includes(value);
                default:
                    throw new Error(`The fake collection has no ${operator}`);
            }
        });
    });
}

// A fake collection with the queries, updates and the one aggregation that the services use
function fakeCollection() {
    const docs = [];
    const update = (doc, { $set = {}, $unset = {} }) => {
        Object.assign(doc, $set);
        for (const path of Object.keys($unset)) {
            const keys = path.split('.');
            const last = keys.pop();
            const parent = keys.length ? getPath(doc, keys.join('.')) : doc;
            delete parent[last];
        }
    };

    return {
        docs,
        find(query, { sort = {} } = {}) {
            const [[field, direction] = []] = Object.entries(sort);
            const found = docs.filter((doc) => matches(doc, query));
            if (field) {
                found.sort((a, b) => direction * (a[field] - b[field]));
            }

            return { toArray: async () => found };
        },
        async findOne(query, options) {
            return (await this.find(query, options).toArray())[0] || null;
        },
        async insertOne(doc) {
            doc._id = doc._id || 'id' + docs.length;
            docs.push(doc);
        },
        async updateOne(query, changes, { upsert } = {}) {
            let doc = docs.find((d) => matches(d, query));
            if (!doc && upsert) {
                doc = { ...query };
                docs.push(doc);
            }
            doc && update(doc, changes);
        },
        async updateMany(query, changes) {
            docs.filter((d) => matches(d, query)).forEach((doc) => update(doc, changes));
        },
        async deleteOne(query) {
            const index = docs.findIndex((d) => matches(d, query));
            index >= 0 && docs.splice(index, 1);
        },
        async deleteMany(query) {
            docs.splice(0, docs.length, ...docs.filter((d) => !matches(d, query)));
        },
        aggregate([{ $match }, { $group }]) {
            if ($group.likes) {
                const likes = new Map();
                for (const { deckId } of docs.filter((d) => matches(d, $match))) {
                    likes.set(deckId, (likes.get(deckId) || 0) + 1);
                }

                return { toArray: async () => [...likes].map(([_id, n]) => ({ _id, likes: n })) };
            }

            const rows = new Map();
            for (const doc of docs.filter((d) => matches(d, $match))) {
                const key = `${doc.copiedFrom.deckId}/${doc.username}`;
                const latest = rows.get(key)?.latest;
                rows.set(key, {
                    _id: { deckId: doc.copiedFrom.deckId, username: doc.username },
                    latest: latest > doc.created ? latest : doc.created
                });
            }

            return { toArray: async () => [...rows.values()] };
        },
        createIndex: async () => 'index'
    };
}

function makeDeck(id, overrides = {}) {
    return Object.assign(
        {
            _id: id,
            username: 'owner',
            name: `Deck ${id}`,
            phoenixborn: [{ id: 'jessa-na-ni', count: 1 }],
            cards: [{ id: 'final-cry', count: 30 }],
            conjurations: [],
            dicepool: [{ magic: 'ceremonial', count: 10 }]
        },
        overrides
    );
}

describe('published decks', function () {
    beforeEach(function () {
        this.sharedDocs = fakeCollection();
        this.deckDocs = fakeCollection();
        this.likeDocs = fakeCollection();
        this.cards = {
            'jessa-na-ni': { name: 'Jessa Na Ni' },
            'aradel-summergaard': { name: 'Aradel Summergaard' },
            'final-cry': { name: 'Final Cry' }
        };
        this.time = Date.now() - 1000 * 1000;
        let ids = 0;
        this.sharedDeckService = new SharedDeckService(
            {},
            { collection: () => this.sharedDocs },
            { newId: () => 'share' + ++ids, now: () => new Date((this.time += 1000)) }
        );
        this.deckService = new AshesDeckService({}, { collection: () => this.deckDocs });

        // the games' records of published decks: { shareId, username, latest, games }
        this.plays = [];
        const gameService = {
            hasPlayedShare: async (share, username) =>
                this.plays.some(
                    (play) =>
                        play.shareId === share.shareId &&
                        (username ? play.username === username : play.username !== share.username)
                ),
            findSharePlayers: async (shareIds) =>
                this.plays.filter((play) => shareIds.includes(play.shareId))
        };
        this.play = (shareId, username, latest = new Date(), gameId = 'game' + this.plays.length) =>
            this.plays.push({
                shareId,
                username,
                latest,
                games: [{ id: gameId, startedAt: latest }]
            });

        const routes = {};
        const register =
            (method) =>
            (path, ...handlers) =>
                (routes[`${method} ${path}`] = handlers[handlers.length - 1]);
        decks.init(
            {
                get: register('GET'),
                post: register('POST'),
                put: register('PUT'),
                patch: register('PATCH'),
                delete: register('DELETE')
            },
            {
                deckService: this.deckService,
                sharedDeckService: this.sharedDeckService,
                gameService,
                likeService: new DeckLikeService(
                    {},
                    { collection: () => this.likeDocs },
                    { now: () => new Date((this.time += 1000)) }
                ),
                cardService: { getAllCards: async () => this.cards }
            }
        );

        // gives { status, body }
        this.call = async (route, username, params = {}, more = {}) => {
            const result = { status: 200 };
            const res = {
                status: (status) => {
                    result.status = status;
                    return res;
                },
                send: (body) => (result.body = body)
            };
            const next = jasmine.createSpy('next');
            const user = username && { username, permissions: more.permissions || {} };
            await routes[route](
                { params, query: more.query || {}, body: more.body || {}, user },
                res,
                next
            );
            expect(next).not.toHaveBeenCalled();
            return result;
        };

        this.addDeck = async (deck) => {
            this.deckDocs.docs.push(deck);
            return (await this.sharedDeckService.share(deck)).shareId;
        };
        this.publish = (shareId, username = 'owner') =>
            this.call('PUT /api/shared-decks/:shareId/published', username, { shareId });
        this.addPublished = async (deck) => {
            const shareId = await this.addDeck(deck);
            expect((await this.publish(shareId, deck.username)).body.success).toBe(true);
            return shareId;
        };
        this.copy = (shareId, username) =>
            this.call('POST /api/decks', username, {}, { body: { deckName: 'Copy', shareId } });
        this.view = (shareId, username) =>
            this.call('GET /api/shared-decks/:shareId', username, { shareId });
        this.remove = (shareId, username = 'owner') =>
            this.call('DELETE /api/shared-decks/:shareId', username, { shareId });
        this.hideOwner = (shareId, username = 'owner') =>
            this.call('DELETE /api/shared-decks/:shareId/owner', username, { shareId });
        this.like = (shareId, username, method = 'PUT') =>
            this.call(`${method} /api/shared-decks/:shareId/like`, username, { shareId });
        this.likedBy = async (username) =>
            (await this.call('GET /api/liked-decks', username)).body.decks;
        this.list = async (query) =>
            (await this.call('GET /api/published-decks', undefined, {}, { query })).body;
        this.listedIds = async (query) => (await this.list(query)).decks.map((d) => d.shareId);
    });

    describe('publishing', function () {
        it('lists only published decks, without the deck id', async function () {
            await this.addDeck(makeDeck('private'));
            const shareId = await this.addPublished(makeDeck('public'));

            const { numDecks, decks: listed } = await this.list();

            expect(numDecks).toBe(1);
            expect(listed[0].shareId).toBe(shareId);
            expect(listed[0].username).toBe('owner');
            expect(listed[0].players).toBe(0);
            expect(listed[0].deckId).toBeUndefined();
            expect(listed[0]._id).toBeUndefined();
        });

        it("refuses someone else's snapshot", async function () {
            const shareId = await this.addDeck(makeDeck('deck'));

            expect((await this.publish(shareId, 'other')).status).toBe(401);
            expect(await this.listedIds()).toEqual([]);
        });

        it('refuses unfinished decks, chimera decks and unreleased cards', async function () {
            const unfinished = await this.addDeck(
                makeDeck('a', { cards: [{ id: 'final-cry', count: 29 }] })
            );
            const chimera = await this.addDeck(makeDeck('b', { mode: 'chimera' }));
            const unreleased = await this.addDeck(makeDeck('c'));

            expect((await this.publish(unfinished)).body.success).toBe(false);
            expect((await this.publish(chimera)).body.success).toBe(false);
            this.cards['final-cry'].restricted = true;
            expect((await this.publish(unreleased)).body.message).toContain('Final Cry');
            expect(this.sharedDocs.docs.some((d) => d.published)).toBe(false);
        });

        it('lists the last published version of a deck, and links older ones to it', async function () {
            const deck = makeDeck('deck');
            const first = await this.addPublished(deck);
            deck.name = 'Better';
            const second = await this.sharedDeckService.share(deck);
            expect(await this.listedIds()).toEqual([first]);

            await this.publish(second.shareId);

            expect(await this.listedIds()).toEqual([second.shareId]);
            expect((await this.view(first)).body.deck.listedShareId).toBe(second.shareId);
            expect((await this.view(second.shareId)).body.deck.listedShareId).toBeUndefined();
        });

        it('says whose deck a published copy is based on', async function () {
            const shareId = await this.addPublished(makeDeck('deck'));
            const copyId = (await this.copy(shareId, 'copier')).body.deck._id;
            const copy = this.deckDocs.docs.find((d) => d._id === copyId);
            Object.assign(copy, makeDeck(copyId, { username: 'copier' }));
            const copyShare = (await this.sharedDeckService.share(copy)).shareId;
            await this.publish(copyShare, 'copier');

            const { deck } = (await this.view(copyShare)).body;
            expect(deck.basedOn).toBe('owner');
            expect(deck.copiedFrom).toBeUndefined();
        });

        it('hides a deck while it has restricted cards', async function () {
            await this.addPublished(makeDeck('deck'));
            this.cards['final-cry'].restricted = true;

            expect((await this.list()).numDecks).toBe(0);
        });
    });

    describe('the list', function () {
        beforeEach(async function () {
            this.old = await this.addPublished(makeDeck('old', { name: 'Old favourite' }));
            this.hot = await this.addPublished(makeDeck('hot', { name: 'Hot' }));
            this.fresh = await this.addPublished(
                makeDeck('new', {
                    name: 'Fresh',
                    phoenixborn: [{ id: 'aradel-summergaard', count: 1 }]
                })
            );
            for (const username of ['a', 'b', 'c']) {
                await this.copy(this.old, username);
            }
            this.deckDocs.docs
                .filter((d) => d.copiedFrom)
                .forEach((d) => (d.created = new Date(Date.now() - 90 * day)));
            await this.copy(this.hot, 'a');
        });

        it('puts decks copied lately first', async function () {
            const { decks: listed } = await this.list();

            expect(listed.map((d) => d.shareId)).toEqual([this.hot, this.fresh, this.old]);
            expect(listed.map((d) => d.players)).toEqual([1, 0, 0]);
        });

        it('counts recent copies and games, or all of them when not sorted by popular', async function () {
            await this.like(this.hot, 'b');
            this.play(this.hot, 'a', new Date(), 'both');
            this.play(this.hot, 'b', new Date(), 'both');
            this.play(this.hot, 'owner');
            this.plays.push({
                shareId: this.hot,
                username: 'c',
                latest: new Date(),
                games: [
                    { id: 'recent', startedAt: new Date() },
                    { id: 'long ago', startedAt: new Date(Date.now() - 90 * day) }
                ]
            });

            const [popular] = (await this.list()).decks;
            expect(popular.shareId).toBe(this.hot);
            expect(popular).toEqual(
                jasmine.objectContaining({ players: 3, copies: 1, games: 2, likes: 1 })
            );

            const all = (await this.list({ sort: 'alltime' })).decks;
            expect(all.find((d) => d.shareId === this.hot).games).toBe(3);
            expect(all.find((d) => d.shareId === this.old).copies).toBe(3);
        });

        it('can sort by all copies or by date', async function () {
            expect(await this.listedIds({ sort: 'alltime' })).toEqual([
                this.old,
                this.hot,
                this.fresh
            ]);
            expect(await this.listedIds({ sort: 'newest' })).toEqual([
                this.fresh,
                this.hot,
                this.old
            ]);
        });

        it('counts each player once, and never the owner', async function () {
            await this.copy(this.hot, 'a');
            await this.copy(this.hot, 'owner');

            expect((await this.list()).decks[0].players).toBe(1);
        });

        it('counts players who played a deck, once with their copies', async function () {
            this.play(this.fresh, 'x');
            this.play(this.fresh, 'y');
            this.play(this.fresh, 'owner');
            this.play(this.hot, 'a');
            this.play(this.old, 'z', new Date(Date.now() - 90 * day));

            const recent = (await this.list()).decks.map((d) => [d.shareId, d.players]);
            expect(recent).toEqual([
                [this.fresh, 2],
                [this.hot, 1],
                [this.old, 0]
            ]);
            expect((await this.list({ sort: 'alltime' })).decks[0].players).toBe(4);
        });

        it('counts players of an older version', async function () {
            const deck = this.deckDocs.docs.find((d) => d._id === 'new');
            this.play(this.fresh, 'x');
            deck.name = 'Fresher';
            await this.publish((await this.sharedDeckService.share(deck)).shareId);

            const { decks: listed } = await this.list({ name: 'fresher' });
            expect(listed[0].players).toBe(1);
        });

        it('filters by name and Phoenixborn, ignoring filters that are not text', async function () {
            expect(await this.listedIds({ name: 'FAV' })).toEqual([this.old]);
            expect(await this.listedIds({ pb: 'aradel-summergaard' })).toEqual([this.fresh]);
            expect((await this.list({ name: { $ne: '' }, pb: ['x'] })).numDecks).toBe(3);
        });

        it('gives a page at a time', async function () {
            const page = await this.list({ sort: 'newest', page: '2', pageSize: '2' });

            expect(page.numDecks).toBe(3);
            expect(page.decks.map((d) => d.shareId)).toEqual([this.old]);
        });
    });

    describe('withdrawing', function () {
        beforeEach(async function () {
            this.deck = makeDeck('deck');
            this.shareId = await this.addPublished(this.deck);
        });

        it('deletes a deck that nobody else has copied', async function () {
            await this.copy(this.shareId, 'owner');
            const { body } = await this.remove(this.shareId);

            expect(body).toEqual({ success: true, deckId: 'deck', shareId: this.shareId });
            expect(this.sharedDocs.docs).toEqual([]);
        });

        it('keeps a copied deck for its owner and the players who copied it', async function () {
            await this.copy(this.shareId, 'copier');
            const { body } = await this.remove(this.shareId);

            expect(body.withdrawn).toBe(true);
            expect((await this.list()).numDecks).toBe(0);
            expect((await this.view(this.shareId)).status).toBe(404);
            expect((await this.view(this.shareId, 'other')).status).toBe(404);
            expect((await this.view(this.shareId, 'owner')).status).toBe(200);
            const { deck } = (await this.view(this.shareId, 'copier')).body;
            expect(deck.withdrawn).toBeDefined();
        });

        it('keeps a played deck for the players who played it', async function () {
            this.play(this.shareId, 'player');
            const { body } = await this.remove(this.shareId);

            expect(body.withdrawn).toBe(true);
            expect((await this.view(this.shareId, 'player')).status).toBe(200);
            expect((await this.view(this.shareId, 'other')).status).toBe(404);
            const copy = (await this.copy(this.shareId, 'player')).body.deck;
            expect(copy.copiedFrom.shareId).toBe(this.shareId);
        });

        it('does not let a player record a copy of a withdrawn deck to see it', async function () {
            await this.copy(this.shareId, 'copier');
            await this.remove(this.shareId);
            const { body } = await this.copy(this.shareId, 'other');

            expect(body.success).toBe(true);
            expect(body.deck.copiedFrom).toBeUndefined();
            expect((await this.view(this.shareId, 'other')).status).toBe(404);
        });

        it('takes the older versions off too, so none takes its place', async function () {
            await this.copy(this.shareId, 'copier');
            this.deck.name = 'Better';
            const second = await this.addPublished(this.deck);
            await this.remove(second);

            expect((await this.list()).numDecks).toBe(0);
            expect(this.sharedDocs.docs.map((d) => d.shareId)).toEqual([this.shareId]);
            expect(this.sharedDocs.docs[0].withdrawn).toBeDefined();
        });

        it('leaves the listed version alone when an older one is removed', async function () {
            this.deck.name = 'Better';
            const second = await this.addPublished(this.deck);
            await this.remove(this.shareId);

            expect(await this.listedIds()).toEqual([second]);
        });

        it('lists it again with its copies when published again', async function () {
            await this.copy(this.shareId, 'copier');
            await this.remove(this.shareId);
            await this.publish(this.shareId);

            const { decks: listed } = await this.list();
            expect(listed.map((d) => [d.shareId, d.players])).toEqual([[this.shareId, 1]]);
        });

        it('gives a new link, not the withdrawn one, when the deck is shared again', async function () {
            await this.copy(this.shareId, 'copier');
            await this.remove(this.shareId);
            const again = await this.sharedDeckService.share(this.deck);

            expect(again.shareId).not.toBe(this.shareId);
        });

        it("takes the owner's name off, once the deck is withdrawn", async function () {
            await this.copy(this.shareId, 'copier');
            expect((await this.hideOwner(this.shareId)).body.success).toBe(false);
            await this.remove(this.shareId);
            expect((await this.hideOwner(this.shareId, 'copier')).status).toBe(401);
            expect((await this.hideOwner(this.shareId)).body.success).toBe(true);

            const { deck } = (await this.view(this.shareId, 'copier')).body;
            expect(deck.username).toBeUndefined();
            await this.copy(this.shareId, 'copier');
            const copies = this.deckDocs.docs.filter((d) => d.copiedFrom);
            expect(copies.length).toBe(2);
            for (const copy of copies) {
                expect(copy.copiedFrom).toEqual({ shareId: this.shareId, deckId: 'deck' });
            }
        });
    });

    describe('likes', function () {
        beforeEach(async function () {
            this.deck = makeDeck('deck');
            this.shareId = await this.addPublished(this.deck);
        });

        it('counts one like per player, which can be taken back', async function () {
            await this.like(this.shareId, 'a');
            await this.like(this.shareId, 'b');
            expect((await this.like(this.shareId, 'a')).body).toEqual({
                success: true,
                canLike: true,
                liked: true,
                likes: 2
            });

            const { body } = await this.like(this.shareId, 'a', 'DELETE');
            expect([body.liked, body.likes]).toEqual([false, 1]);
            expect((await this.view(this.shareId)).body.deck.likes).toBe(1);
        });

        it("refuses the owner's like, and likes of decks that are not published", async function () {
            const link = await this.addDeck(makeDeck('link'));

            expect((await this.like(this.shareId, 'owner', 'GET')).body.canLike).toBe(false);
            expect((await this.like(this.shareId, 'owner')).body.success).toBe(false);
            expect((await this.like(link, 'a')).body.success).toBe(false);
            expect((await this.like('nope', 'a')).status).toBe(404);
            expect(this.likeDocs.docs).toEqual([]);
        });

        it('are shown in the list and sort it, but do not count as players', async function () {
            const other = await this.addPublished(makeDeck('other'));
            await this.like(this.shareId, 'a');

            expect(await this.listedIds()).toEqual([other, this.shareId]);
            const [first] = (await this.list({ sort: 'liked' })).decks;
            expect([first.shareId, first.likes, first.players]).toEqual([this.shareId, 1, 0]);
        });

        it("lists a player's liked decks, latest first, without deck ids", async function () {
            const other = await this.addPublished(makeDeck('other'));
            await this.like(other, 'a');
            await this.like(this.shareId, 'a');

            const liked = await this.likedBy('a');
            expect(liked.map((d) => d.shareId)).toEqual([this.shareId, other]);
            expect(liked[0].deckId).toBeUndefined();
            expect(await this.likedBy('b')).toEqual([]);
        });

        it('keep a withdrawn deck for the players who like it', async function () {
            await this.like(this.shareId, 'a');
            expect((await this.remove(this.shareId)).body.withdrawn).toBe(true);

            expect((await this.view(this.shareId, 'a')).status).toBe(200);
            expect((await this.likedBy('a'))[0].withdrawn).toBeDefined();
            expect((await this.like(this.shareId, 'b')).status).toBe(404);

            const { body } = await this.like(this.shareId, 'a', 'DELETE');
            expect([body.canLike, body.liked]).toEqual([false, false]);
            expect((await this.view(this.shareId, 'a')).status).toBe(404);
        });

        it('stay with the version liked, until the player likes a newer one', async function () {
            await this.like(this.shareId, 'a');
            this.deck.name = 'Better';
            const second = await this.addPublished(this.deck);

            const [liked] = await this.likedBy('a');
            expect([liked.shareId, liked.listedShareId]).toEqual([this.shareId, second]);
            expect((await this.like(second, 'a', 'GET')).body.liked).toBe(false);

            expect((await this.like(second, 'a')).body.likes).toBe(1);
            expect((await this.likedBy('a')).map((d) => d.shareId)).toEqual([second]);
        });

        it('go when a moderator removes the deck', async function () {
            await this.like(this.shareId, 'a');
            await this.call(
                'DELETE /api/published-decks/:shareId',
                'mod',
                { shareId: this.shareId },
                { permissions: { canVerifyDecks: true } }
            );

            expect(this.likeDocs.docs).toEqual([]);
        });

        it('hides a liked deck while it has restricted cards', async function () {
            await this.like(this.shareId, 'a');
            this.cards['final-cry'].restricted = true;

            expect(await this.likedBy('a')).toEqual([]);
        });
    });

    describe('the home screen deck', function () {
        beforeEach(async function () {
            this.popular = await this.addPublished(makeDeck('popular'));
            this.other = await this.addPublished(makeDeck('other'));
            await this.copy(this.popular, 'a');
            this.pin = (shareId, method = 'PUT', permissions = { canVerifyDecks: true }) =>
                this.call(
                    `${method} /api/published-decks/:shareId/pin`,
                    'manager',
                    { shareId },
                    { permissions }
                );
            this.trending = async () => (await this.call('GET /api/trending-deck')).body.deck;
        });

        it('is the most popular one when none is pinned', async function () {
            const deck = await this.trending();

            expect([deck.shareId, deck.players]).toEqual([this.popular, 1]);
            expect(deck.pinnedUntil).toBeUndefined();
            expect(deck.deckId).toBeUndefined();
        });

        it('is missing when no deck is published', async function () {
            this.sharedDocs.docs.length = 0;

            expect(await this.trending()).toBeUndefined();
        });

        it('is the pinned one for a week', async function () {
            const { body } = await this.pin(this.other);
            const pinned = this.time;
            expect(body.pinnedUntil.getTime()).toBe(pinned + 7 * day);

            this.time = pinned + 7 * day - 60 * 1000;
            const deck = await this.trending();
            expect(deck.shareId).toBe(this.other);
            expect(deck.pinnedUntil).toEqual(body.pinnedUntil);
            expect((await this.view(this.other)).body.deck.pinnedUntil).toEqual(body.pinnedUntil);

            this.time = pinned + 7 * day;
            expect((await this.trending()).shareId).toBe(this.popular);
            expect((await this.view(this.other)).body.deck.pinnedUntil).toBeUndefined();
        });

        it('leaves the order of the published decks alone', async function () {
            await this.pin(this.other);

            expect(await this.listedIds()).toEqual([this.popular, this.other]);
        });

        it('is the last one pinned, and unpinning does not bring back the one before', async function () {
            const third = await this.addPublished(makeDeck('third'));
            await this.pin(this.other);
            await this.pin(third);
            expect((await this.trending()).shareId).toBe(third);

            await this.pin(third, 'DELETE');
            expect((await this.trending()).shareId).toBe(this.popular);
        });

        it('is not a pinned deck that is withdrawn, even if published again', async function () {
            await this.copy(this.other, 'a');
            await this.pin(this.other);
            await this.remove(this.other);
            await this.copy(this.popular, 'b');
            expect((await this.trending()).shareId).toBe(this.popular);

            await this.publish(this.other);
            expect((await this.trending()).shareId).toBe(this.popular);
        });

        it('is not a pinned deck with restricted cards', async function () {
            const restricted = await this.addPublished(
                makeDeck('restricted', { phoenixborn: [{ id: 'aradel-summergaard', count: 1 }] })
            );
            await this.pin(restricted);
            this.cards['aradel-summergaard'].restricted = true;

            expect((await this.trending()).shareId).toBe(this.popular);
        });

        it('can only be pinned by a deck manager, and must be published', async function () {
            const link = await this.addDeck(makeDeck('link'));

            expect((await this.pin(this.other, 'PUT', {})).status).toBe(403);
            expect((await this.pin(link)).status).toBe(404);
            expect((await this.pin('nope')).status).toBe(404);
            await this.pin(this.other);
            expect((await this.pin(this.other, 'DELETE', {})).status).toBe(403);
            expect((await this.trending()).shareId).toBe(this.other);
        });
    });

    describe('moderating', function () {
        beforeEach(async function () {
            this.shareId = await this.addPublished(makeDeck('deck'));
            await this.copy(this.shareId, 'copier');
            this.moderate = (permissions) =>
                this.call(
                    'DELETE /api/published-decks/:shareId',
                    'mod',
                    { shareId: this.shareId },
                    { permissions }
                );
        });

        it('removes a deck for everyone, copied or not', async function () {
            expect((await this.moderate({ canVerifyDecks: true })).body.success).toBe(true);
            expect((await this.view(this.shareId, 'copier')).status).toBe(404);
        });

        it('needs the permission', async function () {
            expect((await this.moderate({ canManageUsers: true })).status).toBe(403);
            expect((await this.list()).numDecks).toBe(1);
        });
    });
});
