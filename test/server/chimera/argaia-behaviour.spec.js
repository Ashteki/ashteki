const Dice = require('../../../server/game/dice');

describe('End of Argaia behaviour rolls', function () {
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
                inPlay: ['paradox'],
                deck: Array(8).fill('rampage'),
                spellboard: [],
                threatZone: ['plume'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage'],
                archives: ['red-feather', 'affront-to-the-phoenix']
            }
        });
    });

    function roll(test, phase, value) {
        spyOn(Dice, 'd12Roll').and.returnValue(value);
        test.player2.player.chimeraPhase = phase;
        test.player1.actions.main = false; // a pass would raise a rage die
        test.player1.endTurn();
        expect(test.player2).toHavePrompt('Alerting opponent');
        test.player1.clickOk();
    }

    it('phase 1, 1: reveals', function () {
        roll(this, 1, 1);
        expect(this.plume.facedown).toBe(false);
        expect(this.player1).toHaveDefaultPrompt();
    });

    [
        [1, 2],
        [1, 4],
        [2, 1],
        [2, 3],
        [3, 1],
        [3, 2]
    ].forEach(([phase, value]) => {
        it(`phase ${phase}, ${value}: attacks if able`, function () {
            roll(this, phase, value);
            expect(this.paradox.isAttacker).toBe(true);
            expect(this.plume.facedown).toBe(true);
        });

        it(`phase ${phase}, ${value}: reveals if it cannot attack`, function () {
            this.paradox.tokens.exhaustion = 1;
            roll(this, phase, value);
            expect(this.plume.facedown).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    [
        [1, 5],
        [1, 6],
        [2, 4],
        [2, 6],
        [3, 3],
        [3, 6]
    ].forEach(([phase, value]) => {
        it(`phase ${phase}, ${value}: reveals and attacks with that aspect`, function () {
            roll(this, phase, value);
            expect(this.plume.facedown).toBe(false);
            expect(this.plume.isAttacker).toBe(true);
            expect(this.paradox.isAttacker).toBeFalsy();
        });
    });

    [7, 9].forEach((value) => {
        [1, 2].forEach((phase) => {
            it(`phase ${phase}, ${value}: raises ${phase} rage dice and reveals`, function () {
                spyOn(Dice, 'getRandomInt').and.returnValue(5); // the turn's reroll stays basic
                roll(this, phase, value);
                expect(this.player2.dicepool.filter((d) => d.level === 'power').length).toBe(phase);
                expect(this.plume.facedown).toBe(false);
                expect(this.player1).toHaveDefaultPrompt();
            });
        });

        it(`phase 3, ${value}: removes the top card of the draw pile and reveals`, function () {
            const top = this.player1.player.deck[0];
            roll(this, 3, value);
            expect(top.location).toBe('purged');
            expect(this.player1.player.deck.length).toBe(2);
            expect(this.plume.facedown).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    it('phase 3, 7: reveals when the draw pile is empty', function () {
        this.player1.player.deck.slice().forEach((c) => this.player1.moveCard(c, 'discard'));
        roll(this, 3, 7);
        expect(this.plume.facedown).toBe(false);
        expect(this.player1).toHaveDefaultPrompt();
    });

    [1, 2, 3].forEach((phase) => {
        [10, 11].forEach((value) => {
            it(`phase ${phase}, ${value}: reveals and attaches a Red Feather to it`, function () {
                roll(this, phase, value);
                expect(this.plume.facedown).toBe(false);
                expect(this.plume.upgrades.length).toBe(1);
                expect(this.player2.player.actions.side).toBe(1);
                expect(this.player1).toHaveDefaultPrompt();
            });
        });

        it(`phase ${phase}, 12: adds a Red Rains token and reveals`, function () {
            roll(this, phase, 12);
            expect(this.player2.phoenixborn.redRains).toBe(1);
            expect(this.plume.facedown).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
