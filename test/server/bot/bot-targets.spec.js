describe('Bot targets', function () {
    describe('Exhortation with only one unit', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    hand: ['exhortation'],
                    dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy']
                }
            });
        });

        it('cancels the spell without an error when the second unit cannot be chosen', function () {
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.game.reportError).not.toHaveBeenCalled();
            // no attack bonus was given; the turn carried on to an attack and back to player 1
            expect(this.ironWorker.attack).toBe(2);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe('Keen 1 with no basic die to raise, against Vanish', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'rin-northfell',
                    inPlay: [],
                    dicepool: ['charm', 'natural', 'illusion'],
                    hand: ['vanish']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'orrick-gilstream',
                    inPlay: [],
                    spellboard: ['summon-fox-spirit'],
                    archives: ['fox-spirit'],
                    dicepool: ['illusion', 'time', 'time']
                }
            });
            // a class die the bot could raise, but its die strategy only picks basics
            this.player2.dicepool[1].level = 'class';
        });

        it('summons without an error from Vanish checking the empty die target', function () {
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.foxSpirit.location).toBe('play area');
            expect(this.game.reportError).not.toHaveBeenCalled();
        });
    });
});
