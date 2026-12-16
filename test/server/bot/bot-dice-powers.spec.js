describe('Bot dice powers', function () {
    const setup = (botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight', 'anchornaut'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    // no charm die, so no Heart's Pull
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: [],
                    hand: [],
                    dicepool: ['natural', 'illusion', 'illusion', 'illusion']
                }
            });
            this.player2.dicepool[0].level = 'power';
        };

    describe('with dicePowers, a natural power die and a 1-life opposing unit', function () {
        beforeEach(setup('default'));

        it('destroys that unit with the die power', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('discard');
            expect(this.hammerKnight.damage).toBe(0);
            expect(this.player2.dicepool[0].exhausted).toBe(true);
        });
    });

    describe('without dicePowers', function () {
        beforeEach(setup('baseline'));

        it('does not use the die power', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('play area');
            expect(this.player2.dicepool[0].exhausted).toBe(false);
        });
    });
});
