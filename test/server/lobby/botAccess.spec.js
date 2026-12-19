const Lobby = require('../../../server/lobby');
const User = require('../../../server/models/User');
const { botAccessLevel, canPlayBot } = require('../../../server/botAccess');

const playtester = { permissions: { playtester: true } };
const supporter = { permissions: { isSupporter: true } };
const player = { permissions: {} };

function makeLobby(botAccess) {
    const noop = () => {};

    return new Lobby(null, {
        io: { use: noop, on: noop, emit: noop },
        router: { on: noop, workers: {} },
        userService: { on: noop },
        deckService: {},
        cardService: {},
        configService: {
            getValue: (key) => (key === 'botAccess' ? botAccess : { default: 1 })
        }
    });
}

function connect(lobby, permissions) {
    const socket = {
        id: 's1',
        user: new User({ _id: 'id-alice', username: 'alice', permissions }),
        send: jasmine.createSpy('send'),
        joinChannel: jasmine.createSpy('joinChannel'),
        leaveChannel: jasmine.createSpy('leaveChannel')
    };
    lobby.sockets[socket.id] = socket;

    return socket;
}

function newBotGame(lobby, socket) {
    return lobby.onNewGame(socket, {
        name: 'bot game',
        gameFormat: 'standard',
        newGameType: 'bot'
    });
}

describe('bot access', function () {
    describe('canPlayBot', function () {
        it('lets only playtesters play when set to playtesters', function () {
            expect(canPlayBot(playtester, 'playtesters')).toBe(true);
            expect(canPlayBot(supporter, 'playtesters')).toBe(false);
            expect(canPlayBot(player, 'playtesters')).toBe(false);
        });

        it('adds supporters when set to supporters', function () {
            expect(canPlayBot(playtester, 'supporters')).toBe(true);
            expect(canPlayBot(supporter, 'supporters')).toBe(true);
            expect(canPlayBot(player, 'supporters')).toBe(false);
        });

        it('lets anyone logged in play when set to everyone', function () {
            expect(canPlayBot(player, 'everyone')).toBe(true);
            expect(canPlayBot(undefined, 'everyone')).toBe(false);
        });
    });

    it('treats an unknown or missing setting as playtesters only', function () {
        expect(botAccessLevel({ getValue: () => undefined })).toBe('playtesters');
        expect(botAccessLevel({ getValue: () => 'all' })).toBe('playtesters');
        expect(botAccessLevel({ getValue: () => 'supporters' })).toBe('supporters');
    });

    describe('in the lobby', function () {
        it('refuses a bot game to a player the setting leaves out', async function () {
            const lobby = makeLobby('supporters');
            await newBotGame(lobby, connect(lobby, {}));

            expect(Object.keys(lobby.games).length).toBe(0);
        });

        it('makes a bot game for a player the setting lets in', async function () {
            const lobby = makeLobby('supporters');
            await newBotGame(lobby, connect(lobby, { isSupporter: true }));

            const game = Object.values(lobby.games)[0];
            expect(game.newGameType).toBe('bot');
        });

        it('still makes other games for anyone', async function () {
            const lobby = makeLobby('playtesters');
            await lobby.onNewGame(connect(lobby, {}), { name: 'a game', gameFormat: 'standard' });

            expect(Object.keys(lobby.games).length).toBe(1);
        });
    });
});
