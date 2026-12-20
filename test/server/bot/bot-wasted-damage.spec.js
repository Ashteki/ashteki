describe('Bot damage wasted on a cheap unit (wastedDamageLater)', function () {
    // as in nosuchmethod's game: Aradel's Water Blast (2 damage, once a round), the bot's first
    // move of the round, on a 1/1 Ritualist, with the round still to play
    const setup = (botProfile, botHand = ['hammer-knight'], inPlay = ['ritualist']) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'saria-guideman',
                    inPlay,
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

    const blasted = function () {
        return this.ritualist.location === 'discard';
    };

    describe('with wastedDamageNow', function () {
        beforeEach(setup('wastedDamageNow'));

        it('blasts the cheap unit at once', function () {
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(blasted.call(this)).toBe(true);
            expect(this.aradelSummergaard.exhausted).toBe(true);
        });
    });

    describe('with default', function () {
        beforeEach(setup('default'));

        it('holds the blast while the opponent can still act', function () {
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(this.hammerKnight.location).toBe('play area');
            // the natural dice power's 1 damage may take the Ritualist instead
            expect(this.aradelSummergaard.exhausted).toBe(false);
        });

        it('blasts it once the opponent has passed', function () {
            this.player1.endTurn();
            expect(blasted.call(this)).toBe(true);
        });
    });

    describe('with default and a damaged unit worth more than the damage', function () {
        beforeEach(setup('default', ['hammer-knight'], ['iron-worker']));

        it('blasts it at once', function () {
            // 2 attack and 1 life left: worth 3, more than the blast's 2 damage
            this.ironWorker.addToken('damage', 1);
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(this.ironWorker.location).toBe('discard');
        });
    });

    describe('with default and nothing else to do', function () {
        beforeEach(setup('default', []));

        it('blasts it before passing, as the round may end', function () {
            this.player1.actions.main = false;
            this.player1.endTurn();
            expect(blasted.call(this)).toBe(true);
        });
    });
});
