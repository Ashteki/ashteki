const Dice = require('../../../../server/game/dice');

describe('Decelerate aspect', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'chimera',
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'hammer-knight'],
                spellboard: ['summon-butterfly-monk'],
                dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy'],
                deck: ['purge', 'freezing-blast', 'open-memories', 'summon-gilder'],
                hand: ['golden-veil', 'molten-gold']
            },
            player2: {
                dummy: true,
                phoenixborn: 'end-of-argaia',
                behaviour: 'argaia-behaviour',
                ultimate: 'argaia-ultimate',
                inPlay: ['decelerate', 'annihilation'],
                spellboard: [],
                threatZone: [],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    it('discards the top card after a side action', function () {
        const top = this.player1.player.deck[0];
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');
        expect(top.location).toBe('deck'); // not until the action has resolved
        this.player1.clickCard(this.annihilation);

        expect(this.annihilation.damage).toBe(2);
        expect(top.location).toBe('discard');
        expect(this.player1.player.deck.length).toBe(3);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('ignores a side action that is cancelled', function () {
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');
        this.player1.clickCancel();

        expect(this.player1.player.deck.length).toBe(4);
        expect(this.player1.player.actions.side).toBe(1);
    });

    it('discards after a meditation, once', function () {
        this.player1.clickPrompt('Meditate');
        this.player1.clickCard(this.moltenGold);
        this.player1.clickPrompt('Skip die change');
        expect(this.player1.player.deck.length).toBe(4);
        this.player1.clickPrompt('Stop meditating');

        expect(this.player1.player.deck.length).toBe(3);
    });

    it('ignores a meditation of nothing', function () {
        this.player1.clickPrompt('Meditate');
        this.player1.clickCancel();

        expect(this.player1.player.deck.length).toBe(4);
        expect(this.player1.player.actions.side).toBe(1);
    });

    it('ignores a main action', function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1);
        this.player1.clickAttack(this.annihilation);
        this.player1.clickCard(this.hammerKnight);
        this.player1.clickOk(); // no guard
        this.player1.clickDone(); // aftershock

        expect(this.annihilation.location).toBe('discard');

        expect(this.player1.player.deck.length).toBe(4);
    });

    it('does nothing while exhausted', function () {
        this.decelerate.tokens.exhaustion = 1;
        this.player1.clickCard(this.aradelSummergaard);
        this.player1.clickPrompt('Water Blast');
        this.player1.clickCard(this.annihilation);

        expect(this.player1.player.deck.length).toBe(4);
    });
});
