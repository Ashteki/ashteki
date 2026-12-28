const Lobby = require('../../../server/lobby');
const User = require('../../../server/models/User');

const linkedPairing = {
    id: 'p1',
    player1: 'Al',
    player2: 'Bob D',
    ashtekiP1: 'alice',
    ashtekiP2: 'bob',
    reserved: true
};

function connect(lobby, name) {
    const socket = {
        id: 'socket-' + name,
        user: new User({ _id: 'id-' + name, username: name, permissions: {}, blockList: [] }),
        send: jasmine.createSpy('send'),
        joinChannel: () => {},
        leaveChannel: () => {}
    };
    lobby.sockets[socket.id] = socket;

    return socket;
}

describe('playing a league match', function () {
    beforeEach(function () {
        const noop = () => {};
        this.match = { tag: 'phx', pairing: { ...linkedPairing }, playable: true, decks: {} };
        this.eventService = {
            findMatch: jasmine
                .createSpy('findMatch')
                .and.callFake(async (id) => (id === 'p1' ? this.match : null))
        };
        this.leagueSync = { recordGame: jasmine.createSpy('recordGame').and.resolveTo() };
        this.discordLinks = {
            isNeededFor: jasmine.createSpy('isNeededFor').and.returnValue(true),
            linkOf: jasmine.createSpy('linkOf').and.resolveTo({ id: '42' }),
            start: async (userId, { match }) => `https://discord.test/${userId}/${match}`
        };
        this.lobby = new Lobby(null, {
            io: { use: noop, on: noop, emit: noop },
            router: { on: noop, workers: { node1: { identity: 'node1' } } },
            userService: { on: noop, getUserByUsername: async () => undefined },
            deckService: {},
            cardService: {},
            configService: { getValue: () => 'secret' },
            eventService: this.eventService,
            leagueSync: this.leagueSync,
            discordLinks: this.discordLinks
        });
        this.games = () => Object.values(this.lobby.games);
        this.play = (socket, id = 'p1') => this.lobby.onPlayMatch(socket, id);
        this.expectRefused = async (name, message) => {
            const socket = connect(this.lobby, name);
            await this.play(socket);

            expect(this.games()).toEqual([]);
            expect(socket.send).toHaveBeenCalledOnceWith(
                'gameerror',
                jasmine.stringMatching(message)
            );
        };
    });

    it("makes a game with the league's settings", async function () {
        await this.play(connect(this.lobby, 'alice'));

        const [game] = this.games();
        expect(game.name).toBe('Phoenix League: alice vs bob');
        expect(game.label).toBe('PHX');
        expect(game.gameType).toBe('competitive');
        expect(game.saveReplay).toBe(true);
        expect(game.clockType).toBe('chess');
        expect(game.pairing).toEqual(linkedPairing);
    });

    it("joins the opponent's game when both press Play", async function () {
        await Promise.all([
            this.play(connect(this.lobby, 'alice')),
            this.play(connect(this.lobby, 'bob'))
        ]);

        expect(this.games().length).toBe(1);
        expect(Object.keys(this.games()[0].players).sort()).toEqual(['alice', 'bob']);
    });

    it('makes one game when a player presses Play twice', async function () {
        const alice = connect(this.lobby, 'alice');
        await Promise.all([this.play(alice), this.play(alice)]);

        expect(this.games().length).toBe(1);
        expect(Object.keys(this.games()[0].players)).toEqual(['alice']);
    });

    it('makes none for a player who has left meanwhile', async function () {
        const alice = connect(this.lobby, 'alice');
        const playing = this.play(alice);
        delete this.lobby.sockets[alice.id];
        await playing;

        expect(this.games()).toEqual([]);
    });

    it('works for a client that still sends newgame', async function () {
        await this.lobby.onNewGame(connect(this.lobby, 'alice'), {
            newGameType: 'league',
            name: 'mine',
            ranked: false,
            pairing: { id: 'p1' }
        });

        expect(this.games()[0].name).toBe('Phoenix League: alice vs bob');
        expect(this.games()[0].gameType).toBe('competitive');
    });

    it('is refused to someone who is not in the match', async function () {
        await this.expectRefused('carol', 'not one of your');
    });

    it('is refused for a match that is unknown', async function () {
        const alice = connect(this.lobby, 'alice');
        await this.play(alice, 'other');
        await this.play(alice, null);

        expect(this.games()).toEqual([]);
        expect(alice.send).toHaveBeenCalledTimes(2);
    });

    it('is refused once the match has been played', async function () {
        this.match.pairing.played = true;
        await this.expectRefused('alice', 'already been played');
    });

    it('is refused once its round is over', async function () {
        this.match.playable = false;
        await this.expectRefused('alice', 'round is over');
    });

    it('is refused once it has been given up', async function () {
        Object.assign(this.match.pairing, { played: true, result: { type: 'noresult' } });
        await this.expectRefused('alice', 'given up');
    });

    it('sends a player who has not linked their Discord account to do that first', async function () {
        this.discordLinks.linkOf.and.resolveTo(undefined);
        const alice = connect(this.lobby, 'alice');
        await this.play(alice);

        expect(this.games()).toEqual([]);
        expect(alice.send).toHaveBeenCalledOnceWith('linkdiscord', {
            url: 'https://discord.test/id-alice/p1'
        });
    });

    it('needs no link for a league that is not joined on the site', async function () {
        this.discordLinks.isNeededFor.and.returnValue(false);
        this.discordLinks.linkOf.and.resolveTo(undefined);
        await this.play(connect(this.lobby, 'alice'));

        expect(this.games().length).toBe(1);
        expect(this.lobby.isPlayingMatch('alice', 'p1')).toBe(true);
        expect(this.lobby.isPlayingMatch('bob', 'p1')).toBe(false);
    });

    it('is refused when the link cannot be checked', async function () {
        this.discordLinks.linkOf.and.rejectWith(new Error('no database'));
        await this.expectRefused('alice', 'try again');
    });

    it('is refused for a bye', async function () {
        this.match.pairing.bye = true;
        await this.expectRefused('alice', 'bye');
    });

    it('is refused when the database is away', async function () {
        this.eventService.findMatch.and.rejectWith(new Error('no database'));
        await this.expectRefused('alice', 'try again');
    });

    it('is refused while the match is being played', async function () {
        await this.play(connect(this.lobby, 'alice'));
        this.games()[0].started = true;
        const bob = connect(this.lobby, 'bob');
        await this.play(bob);

        expect(this.games().length).toBe(1);
        expect(bob.send).toHaveBeenCalledWith('gameerror', jasmine.stringMatching('being played'));
    });

    it('knows the match of a game after the lobby restarts', async function () {
        await this.lobby.onNodeReconnected('node1', {
            g1: {
                id: 'g1',
                owner: 'alice',
                started: true,
                pairing: linkedPairing,
                players: { alice: { id: 'x', name: 'alice' } },
                spectators: {}
            }
        });

        expect(this.lobby.games.g1.pairing.id).toBe('p1');
    });

    it('keeps the seats for the two players, when both are known', async function () {
        await this.play(connect(this.lobby, 'alice'));
        const [game] = this.games();
        const carol = connect(this.lobby, 'carol');
        await this.lobby.onJoinGame(carol, game.id);

        expect(Object.keys(game.players)).toEqual(['alice']);
        expect(carol.send).toHaveBeenCalledWith('gameerror', jasmine.any(String));

        await this.lobby.onJoinGame(connect(this.lobby, 'bob'), game.id);
        expect(Object.keys(game.players)).toEqual(['alice', 'bob']);
    });

    it('lets anyone join when the opponent has no link', async function () {
        this.match.pairing = { ...linkedPairing, ashtekiP2: undefined, reserved: false };
        await this.play(connect(this.lobby, 'alice'));
        const [game] = this.games();
        await this.lobby.onJoinGame(connect(this.lobby, 'carol'), game.id);

        expect(Object.keys(game.players)).toEqual(['alice', 'carol']);
    });

    describe('of a tournament', function () {
        beforeEach(function () {
            const deck = (name) => ({
                name,
                phoenixborn: [{ id: 'pb', count: 1 }],
                cards: [{ id: 'bolt', count: 30 }],
                conjurations: [],
                dicepool: [{ magic: 'natural', count: 10 }]
            });
            this.lobby.cards = {
                pb: { name: 'Aradel', stub: 'pb' },
                bolt: { name: 'Bolt', stub: 'bolt' }
            };
            this.match = {
                tournament: {
                    name: 'PHX',
                    slug: 'tournament-phx',
                    game: { gameFormat: 'constructed', ranked: false, clockType: 'none' }
                },
                pairing: {
                    id: 'p1',
                    player1: 'alice',
                    player2: 'bob',
                    ashtekiP1: 'alice',
                    ashtekiP2: 'bob',
                    reserved: true
                },
                playable: true,
                decks: { alice: deck('of alice'), bob: deck('of bob') }
            };
            this.discordLinks.linkOf.and.resolveTo(undefined);
        });

        it("has its settings and the players' submitted decks", async function () {
            await this.play(connect(this.lobby, 'alice'));
            await this.play(connect(this.lobby, 'bob'));

            const [game] = this.games();
            expect(game.name).toBe('PHX: alice vs bob');
            expect(game.label).toBe('tournament-phx');
            expect(game.gameType).toBe('casual');
            expect(game.useGameTimeLimit).toBe(false);
            expect(game.saveReplay).toBe(true);
            for (const name of ['alice', 'bob']) {
                expect(game.players[name].deck.name).toBe(`of ${name}`);
                expect(game.players[name].deck.status.legalToPlay).toBe(true);
                expect(game.players[name].deck.phoenixborn[0].card.name).toBe('Aradel');
            }
            // the event's own copy is left alone
            expect(this.match.decks.alice.phoenixborn[0].card).toBeUndefined();
        });

        it('keeps to those decks, whoever tries to change them', async function () {
            const alice = connect(this.lobby, 'alice');
            await this.play(alice);
            await this.play(connect(this.lobby, 'bob'));
            const [game] = this.games();
            await this.lobby.onSelectDeck(alice, game.id, true, 'other');
            await this.lobby.onSelectDeck(alice, game.id, false, 'other');

            expect(alice.send.calls.allArgs().filter(([name]) => name === 'gameerror').length).toBe(
                2
            );
            expect(game.players.alice.deck.name).toBe('of alice');
            expect(game.players.bob.deck.name).toBe('of bob');
        });

        it('has the submitted deck for someone who joins from the list', async function () {
            await this.play(connect(this.lobby, 'alice'));
            const [game] = this.games();
            await this.lobby.onJoinGame(connect(this.lobby, 'bob'), game.id);
            expect(game.players.bob.deck.name).toBe('of bob');
        });

        it('is refused once the round is closed', async function () {
            this.match.playable = false;
            await this.expectRefused('alice', 'round is over');
        });
    });

    it('survives a result that could not be recorded', async function () {
        this.leagueSync.recordGame.and.rejectWith(new Error('no database'));

        await expectAsync(this.lobby.onMatchFinished({ gameId: 'g1' })).toBeResolved();
    });
});
