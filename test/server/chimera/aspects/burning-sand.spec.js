describe('Burning Sand aspect', function () {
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
                inPlay: ['burning-sand'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('deals 1 damage to all opposing units at the end of the round', function () {
        this.burningSand.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone(); // pin dice
        this.player1.clickCard(this.anchornaut);
        this.player1.clickCard(this.hammerKnight);

        expect(this.anchornaut.location).toBe('discard');
        expect(this.hammerKnight.damage).toBe(1);
        expect(this.game.round).toBe(2);
    });
});
