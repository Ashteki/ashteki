describe('Annihilation aspect', function () {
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
                inPlay: ['annihilation'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('destroys the leftmost unit at the end of the round, even while exhausted', function () {
        this.annihilation.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone(); // pin dice
        this.player1.clickOk(); // unit destroyed alert

        expect(this.anchornaut.location).toBe('discard');
        expect(this.hammerKnight.location).toBe('play area');
        expect(this.game.round).toBe(2);
    });

    it('does nothing without an opposing unit', function () {
        this.player1.player.moveCard(this.anchornaut, 'discard');
        this.player1.player.moveCard(this.hammerKnight, 'discard');
        this.annihilation.tokens.exhaustion = 2;
        this.player1.endTurn();
        this.player1.clickDone();

        expect(this.game.round).toBe(2);
    });
});
