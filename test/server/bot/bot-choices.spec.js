describe('Bot Choice', function () {
    describe('Generosity', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blue-jaguar', 'mist-spirit'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: ['summon-butterfly-monk'],
                    hand: ['generosity']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['rose-fire-dancer', 'iron-worker'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                }
            });
        });

        it('bot makes its own choice, and player 1 gets the remaining one', function () {
            this.player1.play(this.generosity);
            this.player1.clickPrompt('Draw');
            // the bot chooses Unexhaust for itself, so the human is not asked to choose for it
            expect(this).toHaveRecentChatMessage(
                'player2 removes 1 exhaustion token from Saria Guideman'
            );
            expect(this.player1).toHavePromptButton('Heal');
            expect(this.player1).not.toHavePromptButton('Unexhaust');
            this.player1.clickPrompt('Heal');
            this.player1.clickCard(this.aradelSummergaard);
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('bot heals its own damaged unit rather than an undamaged card', function () {
            this.ironWorker.tokens.damage = 1;
            this.player1.play(this.generosity);
            this.player1.clickPrompt('Unexhaust');
            this.player1.clickCard(this.aradelSummergaard);
            // the bot is left with Heal or Draw, and takes Heal
            expect(this.ironWorker.damage).toBe(0);
            expect(this.ironWorker.location).toBe('play area');
            expect(this.player1).toHavePromptButton('Draw');
            this.player1.clickPrompt('Draw');
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
