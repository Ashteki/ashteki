describe('Respark aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'hammer-knight'],
                spellboard: [],
                dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy'],
                deck: ['purge', 'freezing-blast', 'molten-gold'],
                hand: ['summon-iron-rhino']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['respark'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('adds an aspect when destroyed, and still deals its blood damage', function () {
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');
        this.player1.clickCard(this.respark);

        expect(this.respark.location).toBe('discard');
        expect(this.player2.threatZone.length).toBe(1);
        expect(this.player2.phoenixborn.damage).toBe(2);
    });

    it('adds an aspect at the end of the round, above its threat', function () {
        this.respark.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone();

        // replenished to 4 (its threat) in recovery, then one more
        expect(this.player2.player.aspectsInPlay.length).toBe(5);
        expect(this.game.round).toBe(2);
    });
});
