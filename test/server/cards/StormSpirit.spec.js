const { Level } = require('../../../server/constants');

describe('Storm Spirit', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'kanna-galeheart',
                dicepool: ['astral', 'astral', 'natural'],
                spellboard: ['summon-storm-spirit'],
                archives: ['storm-spirit']
            },
            player2: {
                phoenixborn: 'aradel-summergaard',
                dicepool: ['natural', 'charm']
            }
        });
    });

    it("lowers an opponent's die and names it in the chat", function () {
        this.player1.clickCard(this.summonStormSpirit);
        this.player1.clickPrompt('Summon Storm Spirit');
        if (this.player1.hasPrompt('Main')) {
            this.player1.clickPrompt('Main');
        }
        this.player1.clickDie(0);
        this.player1.clickOpponentDie(1);

        expect(this.player2.dicepool[1].level).toBe(Level.Class);
        expect(this.getChatLogs(5)).toContain(
            "player1 uses Storm Spirit to lower player2's charm power die to charm class die"
        );
    });
});
