const EventEmitter = require('events');

const GameServer = require('../../../server/gamenode/gameserver');
const logger = require('../../../server/log');

// What onConnection and Socket use of a socket.io connection
class FakeIoSocket extends EventEmitter {
    constructor(username) {
        super();
        this.id = username;
        this.request = { user: { username } };
        this.handshake = { query: { deltas: '1' } };
        this.join = () => {};
        this.leave = () => {};
        this.disconnect = () => {};
    }

    emit() {
        return true;
    }

    receive(event, ...args) {
        super.emit(event, ...args);
    }
}

describe('A game with an error outside a move', function () {
    beforeEach(function () {
        this.setupTest({
            player1: { phoenixborn: 'aradel-summergaard' },
            player2: { phoenixborn: 'coal-roarkwin' }
        });
        spyOn(logger, 'error');

        // skip the constructor (servers, Redis)
        this.server = Object.create(GameServer.prototype);
        this.server.waitingSockets = new Map();
        this.server.replayRecorders = new WeakMap();
        this.server.configService = { getValue: () => 'secret' };
        this.server.gameSocket = jasmine.createSpyObj('gameSocket', ['send']);
        this.server.games = { [this.game.id]: this.game };
        this.fail = () => {
            throw new Error('broken game');
        };
    });

    it('does not throw when a player disconnects', function () {
        const socket = new FakeIoSocket('player1');
        this.server.onConnection(socket);
        this.server.onConnection(new FakeIoSocket('player2'));
        spyOn(this.server, 'sendGameState').and.callFake(this.fail);

        expect(() => socket.receive('disconnect', 'transport close')).not.toThrow();
        expect(this.server.sendGameState).toHaveBeenCalled();
        expect(logger.error).toHaveBeenCalledWith(
            'Error in onSocketDisconnected',
            jasmine.any(Error)
        );
    });

    it('is closed when empty, and so are the games after it', function () {
        const emptyGame = (id, getSaveState) => ({
            id,
            getSaveState,
            isEmpty: () => true,
            getPlayersAndSpectators: () => ({}),
            stopTimer: () => {}
        });
        this.server.games = { a: emptyGame('a', this.fail), b: emptyGame('b', () => ({})) };

        this.server.clearStaleAndFinishedGames();

        expect(this.server.games).toEqual({});
        expect(this.server.gameSocket.send).toHaveBeenCalledWith('GAMECLOSED', { game: 'a' });
        expect(this.server.gameSocket.send).toHaveBeenCalledWith('GAMECLOSED', { game: 'b' });
    });

    it('is left out when the node tells the lobby its games', function () {
        this.server.games.broken = { id: 'broken', getSummary: this.fail };
        const callback = jasmine.createSpy('callback');

        this.server.onGameSync(callback);

        expect(callback.calls.mostRecent().args[0].map((g) => g.id)).toEqual([this.game.id]);
    });

    it('is closed in the lobby when it could not start', function () {
        const start = this.server.guarded('onStartGame');

        expect(() => start({ id: 'bad', players: null, owner: 'x' })).not.toThrow();

        expect(logger.error).toHaveBeenCalled();
        expect(this.server.games.bad).toBeUndefined();
        expect(this.server.gameSocket.send).toHaveBeenCalledWith('GAMECLOSED', { game: 'bad' });
    });

    it('has its error logged when its state cannot be written', function () {
        spyOn(this.server, 'getDebugData').and.callFake(this.fail);
        const error = new Error('the first error');

        expect(() => this.server.handleError(this.game, error)).not.toThrow();
        expect(logger.error).toHaveBeenCalledWith(jasmine.any(String), error);
    });

    it('stops its clock when it is removed', function () {
        spyOn(this.game, 'stopTimer');
        this.server.removeGame(this.game);
        expect(this.game.stopTimer).toHaveBeenCalled();
    });
});
