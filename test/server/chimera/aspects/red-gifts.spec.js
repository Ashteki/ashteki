const Dice = require('../../../../server/game/dice');

describe('Red Gifts aspect', function () {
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
                inPlay: ['annihilation', 'burning-sand'],
                spellboard: [],
                threatZone: ['red-gifts'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'red-feather', 'red-feather']
            }
        });
    });

    beforeEach(function () {
        spyOn(Dice, 'd12Roll').and.returnValue(1); // reveal
    });

    it('attaches a Red Feather to the leftmost aspect', function () {
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.redGifts.facedown).toBe(false);
        expect(this.annihilation.upgrades.length).toBe(1);
        expect(this.annihilation.life).toBe(4);
        expect(this.burningSand.upgrades.length).toBe(0);
    });

    it('skips aspects that have a Red Feather', function () {
        this.player2.attachUpgrade(this.player2.archives[0], this.annihilation);
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.annihilation.upgrades.length).toBe(1);
        expect(this.burningSand.upgrades.length).toBe(1);
    });

    it('is a defender', function () {
        this.player1.endTurn();
        this.player1.clickOk();

        expect(this.redGifts.anyEffect('defender')).toBe(true);
        expect(this.redGifts.canAttack()).toBeFalsy();
    });
});
