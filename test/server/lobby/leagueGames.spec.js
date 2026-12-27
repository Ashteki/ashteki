const Lobby = require('../../../server/lobby');
const User = require('../../../server/models/User');

const pairing = { id: 'p1', player1: 'Al', player2: 'Bob D', ashtekiP1: 'Alice' };

function connect(lobby, name) {
    const socket = {
        id: 'socket-' + name,
        user: new User({ _id: 'id-' + name, username: name, permissions: {} }),
        send: jasmine.createSpy('send'),
        joinChannel: () => {},
        leaveChannel: () => {}
    };
    lobby.sockets[socket.id] = socket;

    return socket;
}

describe('making a league game', function () {
    beforeEach(function () {
        const noop = () => {};
        this.leagueService = {
            findCurrentPairing: jasmine
                .createSpy('findCurrentPairing')
                .and.callFake(async (id) => (id === 'p1' ? { tag: 'phx', pairing } : null))
        };
        this.gameService = {
            getLeagueGame: jasmine.createSpy('getLeagueGame').and.resolveTo(null)
        };
        this.lobby = new Lobby(null, {
            io: { use: noop, on: noop, emit: noop },
            router: { on: noop, workers: {} },
            userService: { on: noop },
            deckService: {},
            cardService: {},
            configService: { getValue: () => 'secret' },
            leagueService: this.leagueService,
            gameService: this.gameService
        });
        this.games = () => Object.values(this.lobby.games);
        this.play = (socket, details) =>
            this.lobby.onNewGame(socket, {
                newGameType: 'league',
                league: 'phx',
                pairing: { id: 'p1' },
                ...details
            });
        this.expectRefused = (socket, message) => {
            expect(this.games()).toEqual([]);
            expect(socket.send).toHaveBeenCalledOnceWith(
                'gameerror',
                jasmine.stringMatching(message)
            );
        };
    });

    it("uses the server's pairing and settings, not the client's", async function () {
        await this.play(connect(this.lobby, 'alice'), {
            name: 'mine',
            ranked: false,
            saveReplay: false,
            useGameTimeLimit: false,
            password: 'pw',
            pairing: { id: 'p1', player1: 'someone', player2: 'else' }
        });

        const [game] = this.games();
        expect(game.name).toBe('Phoenix League: Alice vs Bob D');
        expect(game.label).toBe('PHX');
        expect(game.gameType).toBe('competitive');
        expect(game.saveReplay).toBe(true);
        expect(game.clockType).toBe('chess');
        expect(game.password).toBeUndefined();
        expect(game.pairing).toEqual(jasmine.objectContaining({ id: 'p1', player1: 'Al' }));
    });

    it('is refused to someone who is not in the pairing', async function () {
        const carol = connect(this.lobby, 'carol');
        await this.play(carol);

        this.expectRefused(carol, 'not one of your');
    });

    it('is refused for a pairing that is not current, or missing', async function () {
        for (const details of [{ pairing: { id: 'old' } }, { pairing: undefined }]) {
            const alice = connect(this.lobby, 'alice');
            await this.play(alice, details);

            this.expectRefused(alice, 'not one of your');
        }
    });

    it('checks a pairing sent with an ordinary game too', async function () {
        const carol = connect(this.lobby, 'carol');
        await this.play(carol, { newGameType: 'pvp', league: undefined });

        this.expectRefused(carol, 'not one of your');
    });

    it('is refused once the pairing has been played', async function () {
        this.gameService.getLeagueGame.and.resolveTo({ gameId: 'g1' });
        const alice = connect(this.lobby, 'alice');
        await this.play(alice);

        this.expectRefused(alice, 'already been played');
    });

    it('is refused when the league database is away', async function () {
        this.leagueService.findCurrentPairing.and.rejectWith(new Error('no database'));
        const alice = connect(this.lobby, 'alice');
        await this.play(alice);

        this.expectRefused(alice, 'try again');
    });

    it('makes one game when Play is pressed twice', async function () {
        const alice = connect(this.lobby, 'alice');
        await Promise.all([this.play(alice), this.play(alice)]);

        expect(this.games().length).toBe(1);
    });

    it('makes none for a player who has left meanwhile', async function () {
        const alice = connect(this.lobby, 'alice');
        const playing = this.play(alice);
        delete this.lobby.sockets[alice.id];
        await playing;

        expect(this.games()).toEqual([]);
    });
});
