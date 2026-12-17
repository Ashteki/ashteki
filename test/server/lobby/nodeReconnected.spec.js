const Lobby = require('../../../server/lobby');

function makeLobby(users) {
    const noop = () => {};
    return new Lobby(null, {
        io: { use: noop, on: noop, emit: noop },
        router: { on: noop, workers: { node1: { identity: 'node1' } } },
        userService: {
            on: noop,
            getUserByUsername: async (name) => users[name]
        },
        deckService: {},
        cardService: {},
        configService: {}
    });
}

function nodeGame(players, spectators = {}) {
    return {
        id: 'game1',
        name: 'a game',
        owner: 'alice',
        started: true,
        solo: true,
        players: players,
        spectators: spectators
    };
}

describe('lobby: a game node reconnects', function () {
    beforeEach(function () {
        // the lobby starts timers; keep them from running
        jasmine.clock().install();
        this.lobby = makeLobby({
            alice: { _id: 'a1', username: 'alice', faveColor: 'red' }
        });
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    for (const opponent of ['Bound Soul', 'Dragonborn', 'Chimera']) {
        it(`summarises a solo game against the ${opponent}`, async function () {
            await this.lobby.onNodeReconnected('node1', {
                game1: nodeGame({
                    alice: { id: 'p1', name: 'alice' },
                    [opponent]: { id: 'p2', name: opponent }
                })
            });

            const summary = this.lobby.games.game1.getSummary();
            expect(summary.players.alice.faveColor).toBe('red');
            expect(summary.players[opponent].name).toBe(opponent);
            expect(this.lobby.games.game1.players[opponent].user.isDummy).toBe(true);
        });
    }

    it('summarises a game with a player or spectator whose account has gone', async function () {
        await this.lobby.onNodeReconnected('node1', {
            game1: nodeGame(
                {
                    alice: { id: 'p1', name: 'alice' },
                    gone: { id: 'p2', name: 'gone' }
                },
                { watcher: { id: 's1', name: 'watcher' } }
            )
        });

        const summary = this.lobby.games.game1.getSummary();
        expect(summary.players.gone.name).toBe('gone');
        expect(summary.players.gone.faveColor).toBeUndefined();
        expect(this.lobby.games.game1.spectators.watcher.user.username).toBe('watcher');
    });
});
