const Dice = require('../../../../server/game/dice');

describe('Ignition aspect', function () {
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
                inPlay: ['annihilation', 'paradox', 'ignition'],
                spellboard: [],
                threatZone: ['rampage'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1);
        this.ignition.tokens.status = 2;
    });

    it('attaches a Red Feather to the rightmost aspect without one', function () {
        this.player1.endTurn();
        this.player1.clickOk();
        expect(this.ignition.status).toBe(1);
        expect(this.ignition.upgrades.length).toBe(1);
        expect(this.paradox.upgrades.length).toBe(0);

        this.player2.player.moveCard(this.rampage, 'discard');
        this.ignition.tokens.exhaustion = 1;
        this.annihilation.tokens.exhaustion = 1;
        this.paradox.tokens.exhaustion = 1;
        this.player1.actions.main = false;
        this.player1.endTurn();
        expect(this.ignition.status).toBe(0);
        expect(this.ignition.upgrades.length).toBe(1);
        expect(this.paradox.upgrades.length).toBe(1);
        expect(this.annihilation.upgrades.length).toBe(0);
    });
});
