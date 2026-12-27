const { deckRecords, isLeagueGame, leagueGameDetails } = require('../../server/leagueGames');
const GameRouter = require('../../server/gamerouter');
const PendingGame = require('../../server/pendinggame');
const User = require('../../server/models/User');

const card = { id: 'molten-gold', name: 'Molten Gold', text: 'card data' };

function makeDeck(name) {
    return {
        _id: 'deck-' + name,
        name: name,
        notes: 'my secret plan',
        phoenixborn: [{ id: 'aradel-summergaard', count: 1, card }],
        cards: [{ id: 'molten-gold', count: 3, ff: true, card }],
        conjurations: [{ id: 'butterfly-monk', count: 2, card }],
        dicepool: [{ magic: 'natural', count: 10 }]
    };
}

function makeGame(details) {
    const user = (name) => new User({ _id: 'id-' + name, username: name, permissions: {} });
    const game = new PendingGame(user('alice'), details);
    game.addPlayer('a1', user('alice'));
    game.addPlayer('b1', user('bob'));
    game.selectDeck('alice', { ...makeDeck('first'), phoenixborn: [{ id: 'pb', card }] });
    game.selectDeck('bob', makeDeck('second'));

    return game;
}

const pairing = { id: 'p1', player1: 'Al', player2: 'Bob D', ashtekiP1: 'alice' };

describe('league games', function () {
    describe('leagueGameDetails', function () {
        it('makes a phoenix league game ranked, with a chess clock and a replay', function () {
            expect(leagueGameDetails('phx', pairing)).toEqual(
                jasmine.objectContaining({
                    name: 'Phoenix League: alice vs Bob D',
                    label: 'PHX',
                    league: 'phx',
                    newGameType: 'league',
                    ranked: true,
                    saveReplay: true,
                    useGameTimeLimit: true,
                    gameTimeLimit: 30,
                    clockType: 'chess'
                })
            );
        });

        it('makes a first five league game unranked, without a clock', function () {
            const details = leagueGameDetails('ffl', pairing);

            expect(details.label).toBe('FFL');
            expect(details.ranked).toBe(false);
            expect(details.useGameTimeLimit).toBe(false);
        });

        it('has no clock for an exempt player', function () {
            const details = leagueGameDetails('phx', { ...pairing, ashtekiP2: 'shadowfire' });

            expect(details.useGameTimeLimit).toBe(false);
            expect(details.clockType).toBeUndefined();
        });
    });

    it('knows a league game by its pairing or its label', function () {
        expect(isLeagueGame({ pairing: { id: 'p1' } })).toBe(true);
        expect(isLeagueGame({ label: 'PHX', pairing: null })).toBe(true);
        expect(isLeagueGame({ label: 'ffl' })).toBe(true);
        expect(isLeagueGame({ label: 'PHX practice' })).toBe(false);
        expect(isLeagueGame({})).toBe(false);
    });

    it('records decks without card data or their description', function () {
        const [, second] = deckRecords(makeGame({ pairing }));

        expect(second).toEqual({
            player: 'bob',
            deckid: 'deck-second',
            name: 'second',
            phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
            cards: [{ id: 'molten-gold', count: 3, ff: true }],
            conjurations: [{ id: 'butterfly-monk', count: 2 }],
            dicepool: [{ magic: 'natural', count: 10 }]
        });
    });

    describe('the record of a started game', function () {
        function start(game) {
            const create = jasmine.createSpy('create').and.resolveTo();
            const router = {
                getNextAvailableGameNode: () => ({ identity: 'node1', numGames: 0 }),
                gameService: { create },
                sendCommand: () => {}
            };
            // a deck has to have card data for the game's save state
            for (const player of Object.values(game.players)) {
                player.deck.phoenixborn[0].card = { name: 'Aradel Summergaard' };
            }
            GameRouter.prototype.startGame.call(router, game);

            return create.calls.mostRecent().args[0];
        }

        it('has the decks of a league game', function () {
            const record = start(makeGame({ pairing }));

            expect(record.decks.map((deck) => deck.name)).toEqual(['first', 'second']);
        });

        it('has no decks for other games', function () {
            expect(start(makeGame({})).decks).toBeUndefined();
        });
    });
});
