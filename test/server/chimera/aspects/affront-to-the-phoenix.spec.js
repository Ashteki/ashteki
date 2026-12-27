describe('Affront to the Phoenix conjured aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'coal-roarkwin',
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
                inPlay: ['affront-to-the-phoenix'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather']
            }
        });
    });

    it('attacks the leftmost unit', function () {
        this.player1.endTurn();

        expect(this.affrontToThePhoenix.isAttacker).toBe(true);
        expect(this.game.attackState.isPBAttack).toBe(false);
        expect(this.game.attackState.battles[0].target).toBe(this.anchornaut);
    });

    it('makes the opponent remove a die at the end of the round', function () {
        this.affrontToThePhoenix.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone(); // pin dice

        expect(this.player1).toHavePrompt('Choose a die to remove from the game');
        expect(this.player1).not.toHavePromptButton('Cancel');
        const die = this.player1.dicepool[1];
        this.player1.clickDie(1);

        expect(this.player1.dicepool.length).toBe(5);
        expect(this.player1.dicepool.includes(die)).toBe(false);
        expect(this.game.round).toBe(2);
    });

    it('counts towards threat but adds no Red Rains token in recovery', function () {
        this.affrontToThePhoenix.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone();
        this.player1.clickDie(0);

        expect(this.player2.player.aspectsInPlay.length).toBe(4);
        expect(this.player2.phoenixborn.redRains).toBe(0);
    });
});
