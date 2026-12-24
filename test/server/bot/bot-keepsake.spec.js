describe('Bot Keepsake', function () {
    const setup = (tokens) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['anchornaut', 'iron-worker'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'victoria-glassfire',
                    spellboard: ['keepsake'],
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
            this.keepsake.tokens.status = tokens;
            // the bot has no units, so it cannot attack instead
        };

    describe('with no status tokens', function () {
        beforeEach(setup(0));

        it('does not use it, as it would deal no damage', function () {
            // Surprise! is used, so nothing fills it
            this.victoriaGlassfire.exhaust();
            this.player1.endTurn();
            expect(this.keepsake.location).toBe('spellboard');
        });

        it('fills it with Surprise!, then uses it to destroy a unit', function () {
            this.player1.endTurn();
            expect(this.keepsake.location).toBe('discard');
            expect(this.ironWorker.location).toBe('discard');
        });
    });

    describe('with 2 status tokens', function () {
        beforeEach(setup(2));

        it('uses it to destroy a unit', function () {
            this.player1.endTurn();
            expect(this.keepsake.location).toBe('discard');
            expect(this.ironWorker.location).toBe('discard');
        });
    });
});
