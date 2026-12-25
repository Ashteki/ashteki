const Lobby = require('../../../server/lobby');
const PendingGame = require('../../../server/pendinggame');
const PublishedDeckService = require('../../../server/services/PublishedDeckService');
const User = require('../../../server/models/User');

const shareId = '1fd226e0-cca6-4193-be06-65582053986d';

function makeDeck(overrides) {
    return {
        name: 'Deck',
        phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
        cards: [{ id: 'molten-gold', count: 30 }],
        conjurations: [],
        dicepool: [{ magic: 'natural', count: 10 }],
        ...overrides
    };
}

describe('choosing a deck in the lobby', function () {
    beforeEach(function () {
        const noop = () => {};
        this.cards = {
            'aradel-summergaard': { id: 'aradel-summergaard', name: 'Aradel Summergaard' },
            'molten-gold': { id: 'molten-gold', name: 'Molten Gold' }
        };
        this.share = makeDeck({
            name: 'Published',
            shareId,
            deckId: 'original',
            username: 'owner',
            published: new Date()
        });
        const decks = {
            mine: makeDeck({ _id: 'mine', username: 'alice', name: 'Mine' }),
            theirs: makeDeck({ _id: 'theirs', username: 'owner', name: 'Theirs' })
        };
        this.users = [];
        const isUser = (share, username) => this.users.includes(username);
        const deckService = {
            getById: async (id) => decks[id] || null,
            hasCopy: async () => false
        };
        this.lobby = new Lobby(null, {
            io: { use: noop, on: noop, emit: noop },
            router: { on: noop, workers: {} },
            userService: { on: noop },
            deckService,
            cardService: { getAllCards: async () => this.cards },
            configService: { getValue: () => 'secret' },
            publishedDecks: new PublishedDeckService(
                { getByShareId: async (id) => (id === shareId ? this.share : null) },
                deckService,
                { hasPlayedShare: async (share, username) => isUser(share, username) },
                { isLiked: async () => false }
            )
        });
        this.lobby.cards = this.cards;

        this.choose = async (deckId, username = 'alice') => {
            const user = new User({ _id: username, username, permissions: {} });
            const game = new PendingGame(user, { gameFormat: 'constructed' });
            game.newGame('s1', user, undefined, true);
            this.lobby.games[game.id] = game;
            const socket = { id: 's1', user, send: noop };
            await this.lobby.onSelectDeck(socket, game.id, true, deckId, false);
            const { deck } = game.players[username];
            return deck?.selected ? deck : undefined;
        };
    });

    it("gives the user's own deck", async function () {
        expect((await this.choose('mine')).name).toBe('Mine');
    });

    it("refuses someone else's deck, and one that does not exist", async function () {
        expect(await this.choose('theirs')).toBeUndefined();
        expect(await this.choose('nope')).toBeUndefined();
    });

    it('gives a published deck by its share id, without the deck id or owner', async function () {
        const deck = await this.choose(shareId);

        expect(deck.name).toBe('Published');
        expect(deck._id).toBe(shareId);
        expect(deck.shareId).toBe(shareId);
        expect(deck.deckId).toBeUndefined();
        expect(deck.username).toBeUndefined();
        expect(deck.status.phoenixbornCount).toBe(1);
    });

    it('refuses a shared deck that is not published', async function () {
        delete this.share.published;

        expect(await this.choose(shareId)).toBeUndefined();
    });

    it('refuses a published deck while it has restricted cards', async function () {
        this.cards['molten-gold'].restricted = true;

        expect(await this.choose(shareId)).toBeUndefined();
    });

    it('gives a withdrawn deck only to its owner and players who use it', async function () {
        this.share.withdrawn = new Date();
        this.users.push('bob');

        expect(await this.choose(shareId)).toBeUndefined();
        expect((await this.choose(shareId, 'bob')).name).toBe('Published');
        expect((await this.choose(shareId, 'owner')).name).toBe('Published');
    });
});
