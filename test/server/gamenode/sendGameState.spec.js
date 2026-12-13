const GameServer = require('../../../server/gamenode/gameserver');

/**
 * Records what the game node sends a player's socket.
 */
class FakeSocket {
    constructor(wantsDeltas) {
        this.wantsDeltas = wantsDeltas;
        this.sent = [];
    }

    send(message, ...args) {
        this.sent.push({ message, args: JSON.parse(JSON.stringify(args)) });
    }
}

describe('Sending the game state', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['blue-jaguar'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                hand: ['molten-gold']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['flute-mage'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });

        // Only sendGameStateToPlayer is used, so skip the constructor (servers, Redis).
        this.server = Object.create(GameServer.prototype);
        this.player = this.game.getPlayerByName('player1');
        this.send = () => this.server.sendGameStateToPlayer(this.game, this.player);
    });

    describe('to a client that asks for deltas', function () {
        beforeEach(function () {
            this.player.socket = new FakeSocket(true);
        });

        it('sends the full state with a sequence number, then patches', function () {
            this.send();
            this.player1.clickPrompt('End Turn');
            this.player1.clickPrompt('Yes');
            this.send();

            const sent = this.player.socket.sent;
            expect(sent.map((s) => s.message)).toEqual(['gamestate', 'gamestatepatch']);
            expect(sent[0].args.length).toBe(2);
            expect(sent[0].args[1]).toBe(1);
            expect(sent[1].args[1]).toBe(2);
        });
    });

    describe('to a client that does not ask for deltas', function () {
        beforeEach(function () {
            this.player.socket = new FakeSocket(false);
        });

        it('sends the full state every time, with no sequence number', function () {
            this.send();
            this.player1.clickPrompt('End Turn');
            this.player1.clickPrompt('Yes');
            this.send();

            const sent = this.player.socket.sent;
            expect(sent.map((s) => s.message)).toEqual(['gamestate', 'gamestate']);
            for (const { args } of sent) {
                expect(args.length).toBe(1);
                expect(args[0].players.player1).toBeDefined();
            }

            expect(sent[1].args[0]).not.toEqual(sent[0].args[0]);
        });

        it('sends the full state even when nothing changed', function () {
            this.send();
            this.send();

            expect(this.player.socket.sent.map((s) => s.message)).toEqual([
                'gamestate',
                'gamestate'
            ]);
        });
    });
});
