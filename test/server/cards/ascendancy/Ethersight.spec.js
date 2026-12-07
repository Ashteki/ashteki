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
                    dicepool: ['natural', 'natural']
                }
            });

            this.player1.attachDie(0, this.kannaGaleheart);
            expect(this.kannaGaleheart.isAirborne).toBe(true);
        });

        it('resolves each copy in turn without asking which to resolve first', function () {
            // take a main action so player2 passing does not end the round
            this.player1.play(this.anchornaut);
            this.player1.clickDie(0);
            this.player1.endTurn();
            this.player2.endTurn();

            // first copy: straight to die selection, no reaction order prompt
            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            this.player1.clickDie(1);
            expect(this.player1.dicepool[1].level).toBe('class');

            // second copy resolves next
            expect(this.player1).toHavePrompt('Choose a die to lower one level');
            this.player1.clickDie(2);
            expect(this.player1.dicepool[2].level).toBe('class');

            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
