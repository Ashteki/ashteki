describe('Immaculate aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'hammer-knight'],
                spellboard: [],
                dicepool: ['natural', 'natural', 'natural', 'charm', 'illusion'],
                deck: ['purge', 'freezing-blast', 'molten-gold'],
                hand: ['molten-gold']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['annihilation', 'immaculate'],
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('stops spells targeting other aspects', function () {
        this.player1.clickCard(this.moltenGold);
        this.player1.clickPrompt('Play this action');

        expect(this.player1).not.toBeAbleToSelect(this.annihilation);
        expect(this.player1).toBeAbleToSelect(this.immaculate);
    });

    it('stops abilities targeting other aspects', function () {
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');

        expect(this.player1).not.toBeAbleToSelect(this.annihilation);
        expect(this.player1).toBeAbleToSelect(this.immaculate);
    });

    it('stops dice powers targeting other aspects', function () {
        this.player1.clickDie(0);
        this.player1.clickPrompt('Natural Dice Power');

        expect(this.player1).not.toBeAbleToSelect(this.annihilation);
        expect(this.player1).toBeAbleToSelect(this.immaculate);
    });

    it('does not stop attacks', function () {
        this.player1.clickAttack(this.annihilation);
        this.player1.clickCard(this.hammerKnight);

        // the defender steps in, as it would without its protection
        expect(this.player1).toHavePrompt('Immaculate guards for Annihilation');
        expect(this.game.attackState.battles[0].target).toBe(this.annihilation);
    });

    it('does not stop the Chimera attaching a Red Feather', function () {
        this.player2.ultimate = null;
        const context = this.game.getFrameworkContext(this.player2.player);
        this.game.actions
            .attachConjuredAlteration({ conjuredAlteration: 'red-feather' })
            .resolve(this.annihilation, context);
        this.game.continue();

        expect(this.annihilation.upgrades.length).toBe(1);
    });

    it('stops protecting once exhausted', function () {
        this.immaculate.tokens.exhaustion = 1;
        this.game.checkGameState(true);
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');

        expect(this.player1).toBeAbleToSelect(this.annihilation);
    });
});
