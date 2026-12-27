describe('Smoldering Rage aspect', function () {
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
                inPlay: ['smoldering-rage'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('discards the top card when it attacks', function () {
        const top = this.player1.player.deck[0];
        this.player1.endTurn();

        expect(this.smolderingRage.isAttacker).toBe(true);
        expect(this.game.attackState.battles[0].target).toBe(this.anchornaut);
        expect(top.location).toBe('discard');
        expect(this.player1.player.deck.length).toBe(2);
    });

    it('discards the top card at the end of the round, even while exhausted', function () {
        this.smolderingRage.tokens.exhaustion = 2;
        const top = this.player1.player.deck[0];
        this.player1.endTurn();
        this.player1.clickDone();

        expect(this.game.round).toBe(2);
        expect(top.location).toBe('discard');
    });
});
