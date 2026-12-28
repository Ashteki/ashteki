const {
    TournamentError,
    TournamentService
} = require('../../../server/services/TournamentService');
const events = require('../../../server/api/events');

const cards = {
    pb: { name: 'Aradel', conjurations: [] },
    other: { name: 'Bolt' },
    unreleased: { name: 'Secret', restricted: true }
};

const makeDeck = (name, username, changes) => ({
    _id: name,
    name,
    username,
    notes: 'private thoughts',
    phoenixborn: [{ id: 'pb', count: 1 }],
    cards: Array.from({ length: 10 }, () => ({ id: 'other', count: 3 })),
    conjurations: [],
    dicepool: [{ magic: 'natural', count: 10 }],
    ...changes
});

// A collection that does what the service asks of the MongoDB driver's
function fakeCollection() {
    const docs = [];
    const isMatch = (value, wanted) => {
        if (wanted && typeof wanted === 'object' && !(wanted instanceof Date)) {
            return (
                (!('$in' in wanted) || wanted.$in.includes(value)) &&
                (!('$exists' in wanted) || (value !== undefined) === wanted.$exists)
            );
        }

        return value === wanted;
    };
    const find = (query) =>
        docs.filter((doc) => Object.keys(query).every((key) => isMatch(doc[key], query[key])));

    return {
        docs,
        find(query) {
            const cursor = {
                sort: () => cursor,
                toArray: async () => structuredClone(find(query))
            };
            return cursor;
        },
        findOne: async (query) => structuredClone(find(query)[0]) || null,
        countDocuments: async (query) => find(query).length,
        async insertOne(doc) {
            docs.push({ _id: `id${docs.length}`, ...structuredClone(doc) });
        },
        async updateOne(query, update, options = {}) {
            let [doc] = find(query);
            if (!doc && options.upsert) {
                doc = { _id: `id${docs.length}`, ...query, ...update.$setOnInsert };
                docs.push(doc);
            }

            Object.assign(doc, structuredClone(update.$set || {}));
            Object.keys(update.$unset || {}).forEach((key) => delete doc[key]);
            for (const [key, value] of Object.entries(update.$push || {})) {
                doc[key].push(value);
            }

            for (const [key, value] of Object.entries(update.$pull || {})) {
                doc[key] = doc[key].filter(({ userId }) => userId !== value.userId);
            }
        }
    };
}

const day = (n) => new Date(Date.UTC(2027, 0, n));

describe('tournaments', function () {
    beforeEach(async function () {
        const userOf = (username, permissions = {}) => ({
            id: `u-${username}`,
            username,
            permissions
        });
        this.to = userOf('olga', { canManageTournaments: true });
        this.helper = userOf('henry');
        [this.ann, this.bob, this.cat] = ['ann', 'bob', 'cat'].map((name) => userOf(name));
        this.decks = [
            makeDeck('ann deck', 'ann'),
            makeDeck('bob deck', 'bob'),
            makeDeck('short', 'ann', { cards: [{ id: 'other', count: 3 }] }),
            makeDeck('early', 'ann', {
                cards: [
                    ...Array.from({ length: 9 }, () => ({ id: 'other', count: 3 })),
                    { id: 'unreleased', count: 3 }
                ]
            })
        ];
        this.eventsStore = fakeCollection();
        this.playersStore = fakeCollection();
        this.now = day(1);
        this.service = new TournamentService(
            {
                eventService: {
                    index: async () => {},
                    events: this.eventsStore,
                    players: this.playersStore
                },
                userService: {
                    getUserByUsername: async (name) =>
                        ['olga', 'henry', 'ann', 'bob', 'cat'].includes(name.toLowerCase())
                            ? { _id: `u-${name.toLowerCase()}`, username: name.toLowerCase() }
                            : undefined
                },
                deckService: {
                    getById: async (id) => this.decks.find((deck) => deck._id === id),
                    getPreconDeckById: async (id) =>
                        id === '5' ? makeDeck('precon', undefined, { precon_group: 1 }) : null
                },
                cardService: { getAllCards: async () => cards },
                publishedDecks: { getPlayable: async () => null }
            },
            { now: () => this.now }
        );
        this.settings = {
            name: 'Winter Cup',
            description: 'All welcome',
            entry: 'open',
            decks: 'required',
            reveal: 'closed',
            startsAt: day(10).toISOString(),
            registrationCloses: day(8).toISOString(),
            deckDeadline: day(9).toISOString(),
            game: { gameFormat: 'constructed', ranked: true, clockType: 'chess', gameTimeLimit: 30 }
        };
        // makes a tournament that is open for registration
        this.make = async (changes) => {
            const slug = await this.service.create(this.to, { ...this.settings, ...changes });
            await this.service.setStatus(slug, this.to, 'open');
            return slug;
        };
        this.refused = (promise, message) =>
            expectAsync(promise).toBeRejectedWithError(TournamentError, message);
        this.statusOf = async (slug, user) =>
            (await this.service.view(slug, this.to)).players.find(
                ({ username }) => username === user.username
            )?.status;
    });

    describe('creating one', function () {
        it('needs the permission', async function () {
            await this.refused(this.service.create(this.ann, this.settings), /organiser/);
        });

        it('is a draft that only its organisers see', async function () {
            const slug = await this.service.create(this.to, this.settings);

            expect(slug).toBe('winter-cup');
            expect(await this.service.view(slug, this.ann)).toBeNull();
            expect(await this.service.view(slug)).toBeNull();
            expect(await this.service.list(this.ann)).toEqual([]);
            const { event } = await this.service.view(slug, this.to);
            expect(event.status).toBe('draft');
            expect(event.startsAt).toEqual(day(10));
            expect(event.game.gameTimeLimit).toBe(30);
        });

        it('gives each one an address, not one of a league or a page', async function () {
            const slugs = [];
            for (const name of ['Winter Cup', 'Winter cup!', 'PHX 2027', 'New', '!!!']) {
                slugs.push(await this.service.create(this.to, { ...this.settings, name }));
            }

            expect(slugs).toEqual([
                'winter-cup',
                'winter-cup-2',
                'tournament-phx-2027',
                'tournament-new',
                'tournament'
            ]);
        });

        it('refuses settings that make no sense', async function () {
            for (const [changes, message] of [
                [{ name: 'ab' }, /name/],
                [{ entry: 'maybe' }, /choices/],
                [{ startsAt: 'soon' }, /start is not a date/],
                [{ startsAt: { $gt: '' } }, /start is not a date/],
                [{ deckDeadline: day(11).toISOString() }, /deck deadline/],
                [{ maxPlayers: 1 }, /most players/],
                [{ league: 'ffl' }, /Phoenix League/],
                [{ game: { gameFormat: 'constructed', clockType: 'chess' } }, /time limit/]
            ]) {
                await this.refused(
                    this.service.create(this.to, { ...this.settings, ...changes }),
                    message
                );
            }
            expect(this.eventsStore.docs).toEqual([]);
        });
    });

    describe('organising one', function () {
        it('is refused to everyone else, whatever they try', async function () {
            const slug = await this.make();
            await this.service.register(slug, this.ann);
            // the permission to create tournaments isn't one to manage others' ones
            const otherTo = { ...this.bob, permissions: { canManageTournaments: true } };
            for (const user of [this.ann, otherTo]) {
                for (const attempt of [
                    () => this.service.updateSettings(slug, user, this.settings),
                    () => this.service.setStatus(slug, user, 'cancel'),
                    () => this.service.addOrganiser(slug, user, user.username),
                    () => this.service.removeOrganiser(slug, user, 'olga'),
                    () => this.service.addPlayers(slug, user, ['cat'], true),
                    () => this.service.changePlayer(slug, user, 'ann', 'reopenDeck')
                ]) {
                    await this.refused(attempt(), /not an organiser/);
                }
            }
        });

        it('can be shared with someone without the permission', async function () {
            const slug = await this.make();
            await this.service.addOrganiser(slug, this.to, 'Henry');
            await this.service.setStatus(slug, this.helper, 'cancel');
            await this.service.removeOrganiser(slug, this.to, 'henry');

            await this.refused(
                this.service.addPlayers(slug, this.helper, ['ann'], false),
                /not an organiser/
            );
            await this.refused(this.service.removeOrganiser(slug, this.to, 'olga'), /needs an/);
            const { log } = (await this.service.view(slug, this.to)).event;
            expect(log.map(({ by, action }) => `${by} ${action}`)).toEqual([
                'olga create',
                'olga open',
                'olga add organiser',
                'henry cancel',
                'olga remove organiser'
            ]);
        });

        it('takes one status after another', async function () {
            const slug = await this.service.create(this.to, { ...this.settings, decks: 'none' });
            const change = (action) => this.service.setStatus(slug, this.to, action);
            for (const action of ['start', 'finish', 'constructor', undefined]) {
                await this.refused(change(action), /can't do that/);
            }

            await change('open');
            await this.refused(change('open'), /can't do that/);
            await this.refused(change('start'), /two players/);
            await this.service.addPlayers(slug, this.to, ['ann', 'bob'], false);
            await change('start');
            await change('finish');
            for (const action of ['open', 'start', 'cancel']) {
                await this.refused(change(action), /can't do that/);
            }
            await this.refused(
                this.service.updateSettings(slug, this.to, this.settings),
                /is over/
            );
        });

        it("doesn't start without the decks it requires", async function () {
            const slug = await this.make();
            await this.service.addPlayers(slug, this.to, ['ann', 'bob'], false);
            await this.service.submitDeck(slug, this.ann, 'ann deck');
            await this.refused(this.service.setStatus(slug, this.to, 'start'), /No deck from bob/);

            await this.service.submitDeck(slug, this.bob, 'bob deck');
            await this.service.setStatus(slug, this.to, 'start');
        });

        it('changes only the name and description once it runs', async function () {
            const slug = await this.make({ decks: 'none' });
            await this.service.addPlayers(slug, this.to, ['ann', 'bob'], false);
            await this.service.setStatus(slug, this.to, 'start');
            await this.service.updateSettings(slug, this.to, {
                name: 'Winter Cup 2027',
                description: '',
                decks: 'required'
            });

            const { event } = await this.service.view(slug, this.ann);
            expect(event.name).toBe('Winter Cup 2027');
            expect(event.slug).toBe('winter-cup');
            expect(event.decks).toBe('none');
        });

        it("doesn't show decks early that were submitted to stay hidden", async function () {
            const slug = await this.make();
            const reveal = { ...this.settings, reveal: 'open' };
            await this.service.register(slug, this.ann);
            await this.service.submitDeck(slug, this.ann, 'ann deck');
            await this.refused(this.service.updateSettings(slug, this.to, reveal), /are fixed/);
            await this.refused(
                this.service.updateSettings(slug, this.to, {
                    ...this.settings,
                    game: { ...this.settings.game, gameFormat: 'precon' }
                }),
                /are fixed/
            );
            await this.service.updateSettings(slug, this.to, { ...this.settings, maxPlayers: 8 });
        });
    });

    describe('registering', function () {
        it('is open until its deadline, and once is enough', async function () {
            const slug = await this.make();
            expect((await this.service.view(slug, this.ann)).event.canRegister).toBe(true);
            expect((await this.service.view(slug)).event.canRegister).toBe(false);
            await this.service.register(slug, this.ann);
            await this.service.register(slug, this.ann);
            expect(this.playersStore.docs.length).toBe(1);

            this.now = day(8);
            expect((await this.service.view(slug, this.bob)).event.canRegister).toBe(false);
            await this.refused(this.service.register(slug, this.bob), /not open/);
        });

        it('stops when it is full, however many try at once', async function () {
            const slug = await this.make({ maxPlayers: 2 });
            const results = await Promise.allSettled(
                [this.ann, this.bob, this.cat].map((user) => this.service.register(slug, user))
            );
            expect(results.map(({ status }) => status)).toEqual([
                'fulfilled',
                'fulfilled',
                'rejected'
            ]);

            // someone leaving makes room
            await this.service.withdraw(slug, this.ann);
            await this.service.register(slug, this.cat);
            await this.refused(this.service.register(slug, this.ann), /full/);
        });

        it('takes an invitation where it is invite only', async function () {
            const slug = await this.make({ entry: 'invite' });
            const added = await this.service.addPlayers(slug, this.to, ['Ann', 'nobody'], true);
            expect(added).toEqual({ added: ['ann'], unknown: ['nobody'] });
            await this.refused(this.service.register(slug, this.bob), /not open/);
            // others aren't told who was invited
            expect((await this.service.view(slug, this.bob)).players).toEqual([]);

            await this.service.withdraw(slug, this.ann);
            expect(await this.statusOf(slug, this.ann)).toBe('declined');
            // they can still change their mind
            this.now = day(9);
            expect((await this.service.view(slug, this.ann)).event.canRegister).toBe(true);
            await this.service.register(slug, this.ann);
            expect(await this.statusOf(slug, this.ann)).toBe('registered');
        });

        it('is refused to someone an organiser removed', async function () {
            const slug = await this.make();
            await this.service.register(slug, this.ann);
            await this.service.changePlayer(slug, this.to, 'ann', 'remove');
            await this.refused(this.service.register(slug, this.ann), /removed you/);

            await this.service.changePlayer(slug, this.to, 'ann', 'restore');
            expect(await this.statusOf(slug, this.ann)).toBe('registered');
        });

        it('keeps the record of a player who drops out', async function () {
            const slug = await this.make({ decks: 'none' });
            await this.service.addPlayers(slug, this.to, ['ann', 'bob', 'cat'], false);
            await this.service.setStatus(slug, this.to, 'start');
            await this.service.withdraw(slug, this.ann);
            await this.service.changePlayer(slug, this.to, 'bob', 'drop');

            const { players } = await this.service.view(slug);
            expect(players.map(({ username, status }) => `${username} ${status}`)).toEqual([
                'ann dropped',
                'bob dropped',
                'cat registered'
            ]);
        });
    });

    describe('submitting a deck', function () {
        beforeEach(async function () {
            this.slug = await this.make();
            await this.service.register(this.slug, this.ann);
            this.submit = (deckId, isPrecon) =>
                this.service.submitDeck(this.slug, this.ann, deckId, isPrecon);
            this.deck = async (user) =>
                (await this.service.view(this.slug, user)).players.find(
                    ({ username }) => username === 'ann'
                ).deck;
        });

        it('keeps a copy, which the player changing theirs does not change', async function () {
            await this.submit('ann deck');
            this.decks[0].name = 'changed';
            this.decks[0].cards.pop();

            const deck = await this.deck(this.ann);
            expect(deck.name).toBe('ann deck');
            expect(deck.cards.length).toBe(10);
            expect(deck.cards[0]).toEqual({ id: 'other', count: 3 });
            expect(deck.notes).toBeUndefined();
            expect(deck.submitted).toEqual(day(1));
        });

        it('shows it to the player and organisers only, until the end', async function () {
            await this.submit('ann deck');
            await this.service.addPlayers(this.slug, this.to, ['bob'], false);
            await this.service.submitDeck(this.slug, this.bob, 'bob deck');
            expect(await this.deck(this.ann)).toBeDefined();
            expect(await this.deck(this.to)).toBeDefined();
            expect(await this.deck(this.bob)).toBeUndefined();
            expect(await this.deck()).toBeUndefined();

            await this.service.setStatus(this.slug, this.to, 'start');
            expect(await this.deck(this.bob)).toBeUndefined();
            await this.service.setStatus(this.slug, this.to, 'finish');
            expect(await this.deck()).toBeDefined();
        });

        it('shows open deck lists from the start, and not before', async function () {
            this.slug = await this.make({ reveal: 'open' });
            await this.service.addPlayers(this.slug, this.to, ['ann', 'bob'], false);
            await this.submit('ann deck');
            await this.service.submitDeck(this.slug, this.bob, 'bob deck');
            expect(await this.deck(this.bob)).toBeUndefined();
            expect(await this.deck()).toBeUndefined();

            await this.service.setStatus(this.slug, this.to, 'start');
            expect(await this.deck(this.bob)).toBeDefined();
            expect(await this.deck()).toBeDefined();
        });

        it("refuses another's deck, an illegal one and unreleased cards", async function () {
            await this.refused(this.submit('bob deck'), /not found/);
            await this.refused(this.submit('no such deck'), /not found/);
            await this.refused(this.submit({ $ne: null }), /not found/);
            await this.refused(this.submit('short'), /not legal/);
            await this.refused(this.submit('early'), /not released/);
            expect(await this.deck(this.ann)).toBeUndefined();
        });

        it("refuses someone who isn't in the tournament", async function () {
            await this.refused(
                this.service.submitDeck(this.slug, this.bob, 'bob deck'),
                /can't submit/
            );
        });

        it('stops at the deadline, unless an organiser reopens it, for one deck', async function () {
            await this.submit('ann deck');
            this.now = day(9);
            await this.refused(this.submit('5', true), /can't submit/);

            await this.service.changePlayer(this.slug, this.to, 'ann', 'reopenDeck');
            await this.submit('5', true);
            expect((await this.deck(this.ann)).name).toBe('precon');
            await this.refused(this.submit('ann deck'), /can't submit/);
        });

        it('is still open to a player added after the deadline', async function () {
            this.now = day(9);
            await this.service.addPlayers(this.slug, this.to, ['bob'], false);
            await this.service.submitDeck(this.slug, this.bob, 'bob deck');
        });

        it('takes only precons in a precon tournament', async function () {
            this.slug = await this.make({ game: { ...this.settings.game, gameFormat: 'precon' } });
            await this.service.register(this.slug, this.ann);
            await this.refused(this.submit('ann deck'), /precon/);
            await this.submit('5', true);
        });
    });

    describe('its API', function () {
        beforeEach(function () {
            const routes = {};
            const server = {};
            for (const method of ['get', 'post', 'put', 'delete']) {
                server[method] = (path, ...handlers) =>
                    (routes[`${method} ${path}`] = handlers.at(-1));
            }
            events.init(server, { tournaments: this.service });
            this.call = async (route, req) => {
                const res = jasmine.createSpyObj('res', ['send', 'status']);
                res.status.and.returnValue(res);
                const next = jasmine.createSpy('next');
                await routes[route]({ params: {}, body: {}, ...req }, res, next);
                expect(next).not.toHaveBeenCalled();
                return {
                    ...res.send.calls.mostRecent().args[0],
                    status: res.status.calls.first()?.args[0]
                };
            };
        });

        it('creates a tournament, and says why when it does not', async function () {
            const created = await this.call('post /api/events', {
                user: this.to,
                body: this.settings
            });
            expect(created).toEqual({ success: true, slug: 'winter-cup', status: undefined });

            const refused = await this.call('post /api/events', {
                user: this.ann,
                body: undefined
            });
            expect(refused.success).toBe(false);
            expect(refused.message).toMatch(/organiser/);
        });

        it('says a draft is not there', async function () {
            await this.service.create(this.to, this.settings);
            const req = { params: { slug: 'winter-cup' } };
            expect((await this.call('get /api/events/:slug', req)).status).toBe(404);
            const asOrganiser = { ...req, user: this.to };
            expect((await this.call('get /api/events/:slug', asOrganiser)).success).toBe(true);
        });
    });
});
