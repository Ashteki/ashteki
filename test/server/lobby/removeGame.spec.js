const Lobby = require('../../../server/lobby');

function makeLobby(router) {
    const noop = () => {};
    return new Lobby(null, {
        io: { use: noop, on: noop, emit: noop },
        router: { on: noop, workers: {}, ...router },
        userService: { on: noop },
        deckService: {},
        cardService: {},
        configService: {}
    });
}

function managerSocket(canManageGames = true) {
    return { user: { username: 'admin', permissions: { canManageGames } } };
}

describe('lobby: a game manager removes a game', function () {
    beforeEach(function () {
        // the lobby starts timers; keep them from running
        jasmine.clock().install();
        this.closeGame = jasmine.createSpy('closeGame');
        this.lobby = makeLobby({ closeGame: this.closeGame });
        this.game = { id: 'game1', name: 'a game', started: true, node: { identity: 'gone' } };
        this.lobby.games.game1 = this.game;
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    it('takes a started game out of the lobby even if its node never answers', function () {
        this.lobby.onRemoveGame(managerSocket(), 'game1');

        expect(this.closeGame).toHaveBeenCalledWith(this.game);
        expect(this.lobby.games.game1).toBeUndefined();
    });

    it('takes a pending game out without asking a node', function () {
        this.game.started = false;
        this.game.node = undefined;

        this.lobby.onRemoveGame(managerSocket(), 'game1');

        expect(this.closeGame).not.toHaveBeenCalled();
        expect(this.lobby.games.game1).toBeUndefined();
    });

    it('ignores the node closing the game afterwards', function () {
        this.lobby.onRemoveGame(managerSocket(), 'game1');

        expect(() => this.lobby.onGameClosed('game1')).not.toThrow();
        expect(this.lobby.games.game1).toBeUndefined();
    });

    it('leaves the game for someone without the permission', function () {
        this.lobby.onRemoveGame(managerSocket(false), 'game1');

        expect(this.closeGame).not.toHaveBeenCalled();
        expect(this.lobby.games.game1).toBe(this.game);
    });
});
