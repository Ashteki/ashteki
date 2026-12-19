const { Level } = require('../../../server/constants');

describe('Hollow', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                dicepool: ['illusion', 'natural'],
                hand: ['hollow']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                dicepool: ['natural', 'charm', 'ceremonial']
            }
        });
    });

    it('lowers 2 opponent dice and names each in the chat', function () {
        this.player1.play(this.hollow);
        expect(this.player1).toHavePrompt("Choose up to 2 of your opponent's dice");
        this.player1.clickOpponentDie(0);
        this.player1.clickOpponentDie(1);
        this.player1.clickPrompt('Done');

        expect(this.player2.dicepool[0].level).toBe(Level.Class);
        expect(this.player2.dicepool[1].level).toBe(Level.Class);
        expect(this.getChatLogs(5)).toContain(
            "player1 uses Hollow to lower player2's natural power die to natural class die," +
                "player2's charm power die to charm class die"
        );
    });
});
