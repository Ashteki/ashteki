// nosuchmethod's report (2026-12-21, an OCB game, the bot playing Harold Westraven): the bot used
// its focused Summon Cerulean Diver paying a sympathy class die while it had 2 sympathy power
// dice ready, so its Focus 1 (1 damage to an opposing unit, if a sympathy power die was spent)
// never happened. The bot pays with the lowest level that matches
describe('Bot paying for a focused power payoff', function () {
    const setup = (spellboard, player1InPlay, botProfile = 'default') =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: player1InPlay,
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'harold-westraven',
                    inPlay: [],
                    spellboard,
                    archives: ['cerulean-diver', 'cerulean-diver'],
                    dicepool: ['sympathy', 'sympathy', 'illusion', 'illusion']
                }
            });
            // one sympathy die a class die, one a power die, as in the game
            const sympathy = this.player2.player.dice.filter((d) => d.magic === 'sympathy');
            sympathy[0].level = 'class';
            sympathy[1].level = 'power';
            this.powerDie = sympathy[1];
            this.classDie = sympathy[0];
        };

    const diverSpells = ['summon-cerulean-diver', 'summon-cerulean-diver'];

    describe('when focused, with an opposing unit', function () {
        beforeEach(setup(diverSpells, ['enchanted-violinist']));

        it('pays with the power die, and deals the damage', function () {
            this.player1.endTurn();
            expect(this.powerDie.exhausted).toBe(true);
            expect(this.classDie.exhausted).toBe(false);
            expect(this.enchantedViolinist.location).toBe('discard');
        });
    });

    describe('when focused, with powerPayoffsIgnored', function () {
        beforeEach(setup(diverSpells, ['enchanted-violinist'], 'powerPayoffsIgnored'));

        it('pays with the class die, as before', function () {
            this.player1.endTurn();
            expect(this.classDie.exhausted).toBe(true);
            expect(this.powerDie.exhausted).toBe(false);
            expect(this.enchantedViolinist.location).toBe('play area');
        });
    });

    describe('a focused Mind Fog Owl book, with an opposing unit', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural', 'natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'harold-westraven',
                    inPlay: [],
                    spellboard: ['summon-mind-fog-owl', 'summon-mind-fog-owl'],
                    archives: ['mind-fog-owl'],
                    dicepool: ['charm', 'charm', 'illusion', 'illusion']
                }
            });
            const charm = this.player2.player.dice.filter((d) => d.magic === 'charm');
            charm[0].level = 'class';
            charm[1].level = 'power';
            this.powerDie = charm[1];
        });

        it('pays with the charm power die, whose power then goes on the opposing unit', function () {
            this.player1.endTurn();
            expect(this.mindFogOwl.location).toBe('play area');
            expect(this.powerDie.parent).toBe(this.hammerKnight);
        });
    });

    describe('when not focused', function () {
        beforeEach(setup(['summon-cerulean-diver'], ['enchanted-violinist']));

        it('keeps the power die', function () {
            this.player1.endTurn();
            expect(this.classDie.exhausted).toBe(true);
            expect(this.powerDie.exhausted).toBe(false);
        });
    });

    describe('when focused, with no opposing unit', function () {
        beforeEach(setup(diverSpells, []));

        it('keeps the power die', function () {
            this.player1.endTurn();
            expect(this.classDie.exhausted).toBe(true);
            expect(this.powerDie.exhausted).toBe(false);
        });
    });
});
