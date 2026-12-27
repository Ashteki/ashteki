describe('Plume aspect', function () {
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
                inPlay: ['plume'],
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('gains a Red Feather when it attacks', function () {
        this.player1.endTurn();

        expect(this.plume.isAttacker).toBe(true);
        expect(this.game.attackState.battles[0].target).toBe(this.anchornaut);
        expect(this.plume.upgrades.length).toBe(1);
        expect(this.plume.life).toBe(4);
    });
});
