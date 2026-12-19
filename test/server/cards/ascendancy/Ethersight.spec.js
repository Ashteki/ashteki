const { Level } = require('../../../../server/constants');

describe('Ethersight', function () {
    describe('multiple copies while airborne', function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'kanna-galeheart',
                    dicepool: ['astral', 'natural', 'natural', 'charm'],
                    spellboard: ['ethersight', 'ethersight'],
                    hand: ['anchornaut']
                },
                player2: {
                    phoenixborn: 'aradel-summergaard',
                    dicepool: ['natural', 'natural', 'charm']
                }
            });

            this.player1.attachDie(0, this.kannaGaleheart);
            expect(this.kannaGaleheart.isAirborne).toBe(true);

            // take a main action so player2 passing does not end the round
            this.player1.play(this.anchornaut);
            this.player1.clickDie(0);
            this.player1.endTurn();
        });

        it("resolves each copy in turn, lowering opponent's dice", function () {
            this.player2.endTurn();

            // first copy: straight to die selection, no reaction order prompt
            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            expect(this.player1).not.toBeAbleToSelectDie(this.player1.dicepool[1]);
            this.player1.clickOpponentDie(0);
            expect(this.player2.dicepool[0].level).toBe(Level.Class);
            expect(this.getChatLogs(5)).toContain(
                "player1 uses Ethersight to lower player2's natural power die to natural class die"
            );

            // second copy resolves next
            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            this.player1.clickOpponentDie(1);
            expect(this.player2.dicepool[1].level).toBe(Level.Class);

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('does not resolve when all opponent dice are basic', function () {
            this.player2.dicepool.forEach((die) => (die.level = Level.Basic));
            this.player2.endTurn();

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('does not resolve when all opponent non-basic dice are exhausted', function () {
            this.player2.dicepool[0].level = Level.Basic;
            this.player2.dicepool[1].exhausted = true;
            this.player2.dicepool[2].exhausted = true;
            this.player2.endTurn();

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('second copy does not resolve once the first has left no non-basic dice', function () {
            this.player2.dicepool[0].level = Level.Basic;
            this.player2.dicepool[1].level = Level.Basic;
            this.player2.dicepool[2].level = Level.Class;
            this.player2.endTurn();

            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            this.player1.clickOpponentDie(2);
            expect(this.player2.dicepool[2].level).toBe(Level.Basic);

            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe("with 'Allow Ethersight to target my dice' enabled", function () {
        beforeEach(function () {
            this.setupTest({
                player1: {
                    phoenixborn: 'kanna-galeheart',
                    dicepool: ['astral', 'natural', 'natural', 'charm'],
                    spellboard: ['ethersight'],
                    hand: ['anchornaut']
                },
                player2: {
                    phoenixborn: 'aradel-summergaard',
                    dicepool: ['natural', 'natural']
                }
            });

            this.player1.player.optionSettings.allowEthersightOwnDice = true;
            this.player1.attachDie(0, this.kannaGaleheart);

            // take a main action so player2 passing does not end the round
            this.player1.play(this.anchornaut);
            this.player1.clickDie(0);
            this.player1.endTurn();
        });

        it('can lower one of my own dice', function () {
            this.player2.endTurn();

            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            expect(this.player1).toBeAbleToSelectDie(this.player1.dicepool[1]);
            expect(this.player1).toBeAbleToSelectDie(this.player2.dicepool[0]);
            this.player1.clickDie(1);
            expect(this.player1.dicepool[1].level).toBe(Level.Class);

            expect(this.player1).toHaveDefaultPrompt();
        });

        it('still resolves when all opponent dice are basic', function () {
            this.player2.dicepool.forEach((die) => (die.level = Level.Basic));
            this.player2.endTurn();

            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            this.player1.clickDie(1);
            expect(this.player1.dicepool[1].level).toBe(Level.Class);

            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
