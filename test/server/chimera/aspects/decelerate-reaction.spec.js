describe('Decelerate aspect and reaction spells', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['hammer-knight'],
                spellboard: [],
                dicepool: ['illusion', 'illusion', 'natural'],
                deck: ['purge', 'freezing-blast', 'open-memories', 'summon-gilder'],
                hand: ['particle-shield']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['plume', 'decelerate'],
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('discards the top card after a reaction spell', function () {
        this.player1.endTurn(); // plume attacks hammer knight
        this.player1.clickDone(); // no guard
        this.player1.clickNo(); // no counter
        this.player1.clickCard(this.particleShield);

        expect(this.particleShield.location).toBe('discard');
        expect(this.hammerKnight.damage).toBe(3);
        // one drawn by the spell, one discarded by Decelerate
        expect(this.player1.player.deck.length).toBe(2);
        expect(this.player1.hand.length).toBe(1);
        expect(this.player1.discard.length).toBe(2);
    });
});
