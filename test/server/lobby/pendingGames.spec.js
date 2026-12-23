const Lobby = require('../../../server/lobby');
const PendingGameStore = require('../../../server/PendingGameStore');
const User = require('../../../server/models/User');

// an in-memory stand-in for the redis client the store uses
function fakeRedis() {
    const data = {};
    const options = {};
    return {
        data,
        options,
        set: async (key, value, setOptions) => {
            data[key] = value;
            options[key] = setOptions;
            return 'OK';
        },
        get: async (key) => (data[key] === undefined ? null : data[key]),
        del: async (key) => {
            delete data[key];
            return 1;
        }
    };
}

const cards = {
    'aradel-summergaard': { id: 'aradel-summergaard', name: 'Aradel Summergaard' },
    'molten-gold': { id: 'molten-gold', name: 'Molten Gold' },
    'butterfly-monk': { id: 'butterfly-monk', name: 'Butterfly Monk' }
};

function makeDeck(name) {
    return {
        _id: 'deck-' + name,
        name: name,
        phoenixborn: [{ id: 'aradel-summergaard', count: 1, card: cards['aradel-summergaard'] }],
        cards: [{ id: 'molten-gold', count: 3, card: cards['molten-gold'] }],
        conjurations: [{ id: 'butterfly-monk', count: 2, card: cards['butterfly-monk'] }],
        dicepool: [{ magic: 'natural', count: 10 }],
        status: { legalToPlay: true },
        selected: true
    };
}

function makeUser(name) {
    return new User({ _id: 'id-' + name, username: name, permissions: {} });
}

function makeLobby(store) {
    const noop = () => {};
    const users = { alice: makeUser('alice'), bob: makeUser('bob') };
    const lobby = new Lobby(null, {
        io: { use: noop, on: noop, emit: noop },
        router: { on: noop, workers: {}, startGame: () => ({ identity: 'node1' }) },
        userService: {
            on: noop,
            getUserByUsername: async (name) => users[name] && users[name].userData
        },
        deckService: {},
        cardService: {},
        configService: { getValue: () => 'secret' },
        pendingGameStore: store
    });
    lobby.cards = cards;

    return lobby;
}

function connect(lobby, name, id) {
    const socket = {
        id: id,
        user: makeUser(name),
        send: jasmine.createSpy('send'),
        joinChannel: jasmine.createSpy('joinChannel'),
        leaveChannel: jasmine.createSpy('leaveChannel')
    };
    lobby.sockets[id] = socket;

    return socket;
}

async function makeGame(lobby, alice, bob) {
    await lobby.onNewGame(alice, { name: 'a game', gameFormat: 'standard', password: 'pw' });
    const game = Object.values(lobby.games)[0];
    await lobby.onJoinGame(bob, game.id, 'pw');
    game.players.alice.deck = makeDeck('alice deck');
    game.players.bob.deck = makeDeck('bob deck');

    return game;
}

function sentGameState(socket) {
    return socket.send.calls.allArgs().filter((args) => args[0] === 'gamestate');
}

describe('pending games', function () {
    beforeEach(function () {
        // the lobby starts timers; the tests move the clock themselves
        jasmine.clock().install();
        jasmine.clock().mockDate(new Date(2026, 11, 18));
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    describe('when a player loses the lobby connection', function () {
        beforeEach(async function () {
            this.lobby = makeLobby();
            this.alice = connect(this.lobby, 'alice', 'a1');
            this.bob = connect(this.lobby, 'bob', 'b1');
            this.game = await makeGame(this.lobby, this.alice, this.bob);

            this.lobby.onSocketDisconnected(this.bob, 'transport close');
            delete this.lobby.sockets.b1;
        });

        it('keeps their seat for a while', function () {
            expect(this.game.players.bob).toBeDefined();
            expect(this.game.players.bob.disconnected).toBe(true);
            expect(this.lobby.games[this.game.id]).toBe(this.game);
        });

        it('gives them their seat back when they return', async function () {
            const bob = connect(this.lobby, 'bob', 'b2');
            await this.lobby.doPostAuth(bob);

            expect(this.game.players.bob.disconnected).toBe(false);
            expect(this.game.players.bob.id).toBe('b2');
            expect(bob.joinChannel).toHaveBeenCalledWith(this.game.id);
            expect(sentGameState(bob).length).toBe(1);

            jasmine.clock().tick(10 * 60 * 1000);
            expect(this.game.players.bob).toBeDefined();
        });

        it('takes them out of the game if they do not return', function () {
            jasmine.clock().tick(91 * 1000);

            expect(this.game.players.bob).toBeUndefined();
            expect(this.lobby.games[this.game.id]).toBe(this.game);
        });

        it('does not let the game start without them', function () {
            this.lobby.onStartGame(this.alice, this.game.id);

            expect(this.game.started).toBe(false);
            expect(this.alice.send).toHaveBeenCalledWith(
                'gameerror',
                'Waiting for bob to reconnect.'
            );
        });

        it('closes the game once no one is left or coming back', function () {
            this.lobby.onSocketDisconnected(this.alice, 'transport close');
            delete this.lobby.sockets.a1;
            expect(this.lobby.games[this.game.id]).toBe(this.game);

            jasmine.clock().tick(91 * 1000);
            expect(this.lobby.games[this.game.id]).toBeUndefined();
        });
    });

    it('keeps a player who closes an old tab after opening a new one', async function () {
        const lobby = makeLobby();
        const alice = connect(lobby, 'alice', 'a1');
        const bob = connect(lobby, 'bob', 'b1');
        const game = await makeGame(lobby, alice, bob);

        const newTab = connect(lobby, 'bob', 'b2');
        await lobby.doPostAuth(newTab);
        lobby.onSocketDisconnected(bob, 'transport close');

        expect(game.players.bob.disconnected).toBeFalsy();
        expect(game.players.bob.id).toBe('b2');
    });

    describe('saved', function () {
        beforeEach(async function () {
            this.redis = fakeRedis();
            this.store = new PendingGameStore(this.redis);

            const oldLobby = makeLobby(this.store);
            this.game = await makeGame(
                oldLobby,
                connect(oldLobby, 'alice', 'a1'),
                connect(oldLobby, 'bob', 'b1')
            );
            this.saved = await oldLobby.savePendingGames();

            this.lobby = makeLobby(this.store);
        });

        it('stores the decks without their card data', function () {
            expect(this.saved).toBe(1);
            const stored = JSON.parse(this.redis.data[PendingGameStore.KEY]);
            expect(stored[0].players[0].deck.cards[0]).toEqual({ id: 'molten-gold', count: 3 });
        });

        it('expire after 10 minutes', function () {
            expect(this.redis.options[PendingGameStore.KEY]).toEqual({
                expiration: { type: 'EX', value: 600 }
            });
        });

        it('are restored when one of their players comes back', async function () {
            const alice = connect(this.lobby, 'alice', 'a2');
            await this.lobby.doPostAuth(alice);

            const game = this.lobby.games[this.game.id];
            expect(game).toBeDefined();
            expect(game.name).toBe('a game');
            expect(game.password).toBe(this.game.password);
            expect(game.createdAt.getTime()).toBe(this.game.createdAt.getTime());
            expect(game.owner.username).toBe('alice');
            expect(game.players.alice.owner).toBe(true);
            expect(game.players.alice.id).toBe('a2');
            expect(game.players.alice.disconnected).toBe(false);
            expect(game.players.bob.disconnected).toBe(true);
            expect(game.players.bob.deck.name).toBe('bob deck');
            expect(game.players.bob.deck.cards[0].card).toBe(cards['molten-gold']);
            expect(sentGameState(alice).length).toBe(1);
        });

        it('seat the other player when they come back too', async function () {
            await this.lobby.doPostAuth(connect(this.lobby, 'alice', 'a2'));
            const bob = connect(this.lobby, 'bob', 'b2');
            await this.lobby.doPostAuth(bob);

            const game = this.lobby.games[this.game.id];
            expect(Object.keys(this.lobby.games).length).toBe(1);
            expect(game.players.bob.disconnected).toBe(false);
            expect(game.players.bob.id).toBe('b2');
        });

        it('are not restored twice', async function () {
            const alice = connect(this.lobby, 'alice', 'a2');
            await this.lobby.doPostAuth(alice);
            this.lobby.onLeaveGame(alice);
            jasmine.clock().tick(91 * 1000);
            expect(this.lobby.games[this.game.id]).toBeUndefined();

            await this.lobby.doPostAuth(connect(this.lobby, 'bob', 'b2'));
            expect(this.lobby.games[this.game.id]).toBeUndefined();
        });

        it('are not restored once the lobby has been up a while', async function () {
            jasmine.clock().tick(6 * 60 * 1000);
            await this.lobby.doPostAuth(connect(this.lobby, 'alice', 'a2'));

            expect(this.lobby.games[this.game.id]).toBeUndefined();
        });
    });

    it('restores a game against the bot with its profile', async function () {
        const store = new PendingGameStore(fakeRedis());
        const oldLobby = makeLobby(store);
        oldLobby.configService.getValue = (key) =>
            key === 'botProfiles' ? { meditateMore: 1 } : 'everyone';
        await oldLobby.onNewGame(connect(oldLobby, 'alice', 'a1'), {
            name: 'bot game',
            gameFormat: 'standard',
            newGameType: 'bot'
        });
        const oldGame = Object.values(oldLobby.games)[0];
        await oldLobby.savePendingGames();

        const lobby = makeLobby(store);
        await lobby.doPostAuth(connect(lobby, 'alice', 'a2'));

        const game = lobby.games[oldGame.id];
        expect(game.solo).toBe(true);
        expect(game.players['Bound Soul'].isBot).toBe(true);
        expect(game.players['Bound Soul'].id).toBe(0);
        expect(game.players['Bound Soul'].botProfile).toBe('meditateMore');
    });
});
