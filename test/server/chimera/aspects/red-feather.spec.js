describe('Red Feather alteration', function () {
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
                inPlay: ['annihilation', 'paradox'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: Array(7).fill('red-feather')
            }
        });
    });

    it('places a wound for each feather at the end of the round, on exhausted aspects too', function () {
        this.player1.player.moveCard(this.anchornaut, 'discard');
        this.player1.player.moveCard(this.hammerKnight, 'discard');
        this.annihilation.tokens.exhaustion = 2;
        this.paradox.tokens.exhaustion = 2;
        const feathers = this.player2.archives.filter((c) => c.id === 'red-feather');
        expect(feathers.length).toBe(7);
        feathers.forEach((f, i) =>
            this.player2.attachUpgrade(f, i < 5 ? this.annihilation : this.paradox)
        );
        expect(this.annihilation.life).toBe(8);
        expect(this.paradox.life).toBe(4);

        this.player1.endTurn();
        this.player1.clickDone();

        expect(this.game.round).toBe(2);
        expect(this.coalRoarkwin.damage).toBe(7);
        const log = this.game.getPlainTextLog();
        expect(log.match(/ to place 1 wound/g).length).toBe(7); // one line each
    });
});
