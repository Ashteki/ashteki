describe('Bot Recollect', function () {
    const setup = (discard) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'orrick-gilstream',
                    spellboard: ['chant-of-revenge', 'concentration'],
                    hand: ['recollect'],
                    discard,
                    dicepool: ['time']
                }
            });
            // leave only Recollect to use
            this.orrickGilstream.exhaust();
            this.concentration.exhaust();
            this.chantOfRevenge.exhaust();
        };

    describe('with copies of one ready spell in the discard pile', function () {
        beforeEach(setup(['concentration', 'concentration', 'anchornaut']));

        it('takes them back', function () {
            this.player1.endTurn();
            expect(this.recollect.location).toBe('discard');
            // one is then played with the side action, to focus the copy in play
            const { hand, spellboard, discard } = this.player2.player;
            const copies = (cards) => cards.filter((c) => c.id === 'concentration').length;
            expect(copies(discard)).toBe(0);
            expect(copies(hand)).toBe(1);
            expect(copies(spellboard)).toBe(2);
        });
    });

    describe('with no copies in the discard pile', function () {
        beforeEach(setup(['anchornaut']));

        it('keeps the card', function () {
            this.player1.endTurn();
            expect(this.recollect.location).toBe('hand');
        });
    });
});
