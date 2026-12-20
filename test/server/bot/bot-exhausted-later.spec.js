describe('Bot actions on exhausted units (exhaustedTargetsLater)', function () {
    // as in nosuchmethod's game: Aradel's Water Blast (2 damage, once a round) on an exhausted
    // unit early in the round, with the round still to play
    const setup = (botProfile, botHand = ['hammer-knight']) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    dicepool: ['divine', 'divine', 'illusion', 'illusion'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    spellboard: [],
                    hand: botHand,
                    dicepool: ['natural', 'natural', 'natural', 'ceremonial', 'ceremonial']
                }
            });
        };

    const waterBlasted = function () {
        return this.ironWorker.location === 'discard';
    };

    describe('with exhaustedNow', function () {
        beforeEach(setup('exhaustedNow'));

        it('blasts the exhausted unit at once', function () {
            this.ironWorker.exhaust();
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(waterBlasted.call(this)).toBe(true);
        });
    });

    describe('with default', function () {
        beforeEach(setup('default'));

        it('holds the blast while the opponent can still act', function () {
            this.ironWorker.exhaust();
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(this.hammerKnight.location).toBe('play area');
            expect(waterBlasted.call(this)).toBe(false);
            expect(this.aradelSummergaard.exhausted).toBe(false);
        });

        it('blasts it once the opponent has passed', function () {
            this.ironWorker.exhaust();
            this.player1.endTurn();
            expect(waterBlasted.call(this)).toBe(true);
        });

        it('blasts a ready unit at once', function () {
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(waterBlasted.call(this)).toBe(true);
        });
    });

    describe('with default and nothing else to do', function () {
        beforeEach(setup('default', []));

        it('blasts it before passing, as the round may end', function () {
            this.ironWorker.exhaust();
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(waterBlasted.call(this)).toBe(true);
        });
    });
});
