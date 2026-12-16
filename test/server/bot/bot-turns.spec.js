describe('Bot turns', function () {
    const setup = (botOptions) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['mist-spirit'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: Object.assign(
                    {
                        dummy: true,
                        bot: true,
                        phoenixborn: 'saria-guideman',
                        spellboard: [],
                        dicepool: ['illusion', 'illusion', 'charm', 'charm']
                    },
                    botOptions
                )
            });
        };

    describe('with nothing to play and a unit that can attack', function () {
        beforeEach(setup({ inPlay: ['iron-worker'], hand: [] }));

        it('attacks the phoenixborn, and player 1 is asked to block', function () {
            this.player1.endTurn();
            expect(this.ironWorker.isAttacker).toBe(true);
            expect(this.player1).toHavePrompt('Choose a blocker');
        });
    });

    describe('with nothing to play and no units', function () {
        beforeEach(setup({ inPlay: [], hand: [] }));

        it('passes its main action, which ends the round as player 1 passed too', function () {
            this.player1.endTurn();
            expect(this.player2.player.passedMain).toBe(true);
            expect(this.player1).toHavePrompt('Select dice to keep');
        });
    });

    describe('with a card to play', function () {
        beforeEach(setup({ inPlay: [], hand: ['summon-false-demon'] }));

        it('plays it, then ends its turn without passing', function () {
            this.player1.endTurn();
            expect(this.summonFalseDemon.location).toBe('spellboard');
            expect(this.player2.player.passedMain).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});
