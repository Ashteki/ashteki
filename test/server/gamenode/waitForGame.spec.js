const EventEmitter = require('events');

const GameServer = require('../../../server/gamenode/gameserver');

// What onConnection and Socket use of a socket.io connection
class FakeIoSocket extends EventEmitter {
    constructor(username, id = 'socket1') {
        super();
        this.id = id;
        this.request = { user: { username } };
        this.handshake = { query: { deltas: '1' } };
        this.sent = [];
        this.disconnect = jasmine.createSpy('disconnect');
        this.join = () => {};
        this.leave = () => {};
    }

    // socket.io's emit sends to the client; receive is an event from it
    emit(message) {
        this.sent.push(message);
        return true;
    }

    receive(event, ...args) {
        super.emit(event, ...args);
    }
}

describe('A player who connects before their game has arrived', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { phoenixborn: 'aradel-summergaard' },
            player2: { phoenixborn: 'coal-roarkwin' }
        });
        jasmine.clock().install();

        // skip the constructor (servers, Redis)
        this.server = Object.create(GameServer.prototype);
        this.server.games = {};
        this.server.waitingSockets = new Map();
        this.server.configService = { getValue: () => 'secret' };
        this.gameArrives = () => {
            this.server.games[this.game.id] = this.game;
            this.server.connectWaitingSockets();
        };
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    it('is connected to it when it arrives, and stays connected', function () {
        const socket = new FakeIoSocket('player1');
        this.server.onConnection(socket);
        expect(socket.sent).toEqual([]);

        jasmine.clock().tick(500);
        this.gameArrives();

        expect(socket.sent).toContain('gamestate');
        expect(this.game.getPlayerByName('player1').id).toBe('socket1');
        jasmine.clock().tick(60 * 1000);
        expect(socket.disconnect).not.toHaveBeenCalled();
    });

    it('is disconnected if none arrives', function () {
        const socket = new FakeIoSocket('player1');
        this.server.onConnection(socket);

        jasmine.clock().tick(9000);
        expect(socket.disconnect).not.toHaveBeenCalled();
        jasmine.clock().tick(1500);
        expect(socket.disconnect).toHaveBeenCalledTimes(1);
        expect(this.server.waitingSockets.size).toBe(0);
    });

    it("goes on waiting when it is someone else's game", function () {
        const socket = new FakeIoSocket('someone');
        this.server.onConnection(socket);
        this.gameArrives();

        expect(socket.sent).toEqual([]);
        expect(this.server.waitingSockets.size).toBe(1);
    });

    it('is forgotten if they leave while waiting', function () {
        const socket = new FakeIoSocket('player1');
        this.server.onConnection(socket);
        socket.receive('disconnect', 'transport close');
        this.gameArrives();

        expect(this.server.waitingSockets.size).toBe(0);
        expect(socket.sent).toEqual([]);
        expect(this.game.getPlayerByName('player1').id).not.toBe('socket1');
    });

    it('is connected as soon as the node has set the game up', function () {
        spyOn(this.server, 'connectWaitingSockets');
        const player = (name) => ({
            name,
            user: { username: name, settings: { optionSettings: {} } },
            deck: this.game.getPlayerByName(name).deckData
        });
        this.server.onStartGame({
            id: 'new-game',
            owner: { username: 'player1' },
            players: { player1: player('player1'), player2: player('player2') },
            spectators: {}
        });

        expect(this.server.games['new-game'].started).toBe(true);
        expect(this.server.connectWaitingSockets).toHaveBeenCalledTimes(1);
    });
});
