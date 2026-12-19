describe('Bot books before summons (booksFirst)', function () {
    const setup = (botProfile, dicepool, hand = ['summon-butterfly-monk']) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: ['summon-false-demon'],
                    dicepool,
                    hand,
                    // one Butterfly Monk to summon, so its book scores below a False Demon now
                    archives: ['false-demon', 'false-demon', 'butterfly-monk']
                }
            });
        };

    // no natural die, so no dice power
    const dice = ['illusion', 'illusion', 'charm', 'charm', 'divine', 'divine'];

    describe('with default', function () {
        beforeEach(setup('default', dice));

        it('summons first', function () {
            this.player1.endTurn();
            expect(this.summonButterflyMonk.location).toBe('hand');
            expect(this.summonFalseDemon.exhausted).toBe(true);
        });
    });

    describe('with booksFirst', function () {
        beforeEach(setup('booksFirst', dice));

        it('plays the book first and keeps the summon for a later turn', function () {
            this.player1.endTurn();
            expect(this.summonButterflyMonk.location).toBe('spellboard');
            expect(this.summonFalseDemon.exhausted).toBe(false);
        });
    });

    describe('with booksFirst in round 2', function () {
        beforeEach(setup('booksFirst', dice));

        it('summons first, as default', function () {
            this.game.round = 2;
            this.player1.endTurn();
            expect(this.summonButterflyMonk.location).toBe('hand');
            expect(this.summonFalseDemon.exhausted).toBe(true);
        });
    });

    describe('with booksFirstAlways in round 2', function () {
        beforeEach(setup('booksFirstAlways', dice));

        it('plays the book first', function () {
            this.game.round = 2;
            this.player1.endTurn();
            expect(this.summonButterflyMonk.location).toBe('spellboard');
            expect(this.summonFalseDemon.exhausted).toBe(false);
        });
    });

    describe('when the book would leave the summon unpaid', function () {
        // Abundance's book takes an illusion die, and False Demon needs one with another die
        beforeEach(setup('booksFirst', ['illusion', 'illusion'], ['abundance']));

        it('summons with the dice it has', function () {
            this.player1.endTurn();
            expect(this.summonFalseDemon.exhausted).toBe(true);
        });
    });
});
