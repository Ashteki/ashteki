describe('Bot fleeting alterations (fleetingAlterations)', function () {
    // as in nosuchmethod's game: Massive Growth (+4/+4, discarded at the end of the round) on a
    // damaged Mind Fog Owl, which then attacked a Void Phantom (3/1) it would have killed
    // anyway, and was destroyed when Growth was discarded
    const setup = (botProfile, target) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [target],
                    dicepool: ['divine', 'divine', 'illusion', 'illusion'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['mind-fog-owl'],
                    spellboard: [],
                    hand: ['massive-growth'],
                    // no charm die for Saria's Heart's Pull; the natural die a class die, as in
                    // the game, so no dice power
                    dicepool: ['natural', 'natural', 'divine', 'divine']
                }
            });
        };

    const botTurn = function () {
        this.mindFogOwl.addToken('damage', 1);
        this.player2.dicepool
            .filter((d) => d.magic === 'natural')
            .forEach((d) => (d.level = 'class'));
        this.player1.actions.main = false;
        this.player1.endTurn();
    };

    describe('against a unit the owl kills anyway', function () {
        describe('with fleetingFlat', function () {
            beforeEach(setup('fleetingFlat', 'void-phantom'));

            it('plays Massive Growth on the owl', function () {
                botTurn.call(this);
                expect(this.massiveGrowth.location).toBe('play area');
            });
        });

        describe('with default', function () {
            beforeEach(setup('default', 'void-phantom'));

            it('keeps Massive Growth in hand', function () {
                botTurn.call(this);
                expect(this.massiveGrowth.location).toBe('hand');
            });
        });
    });

    describe('against a unit only the grown owl kills', function () {
        beforeEach(setup('default', 'hammer-knight'));

        it('plays Massive Growth on the owl', function () {
            botTurn.call(this);
            expect(this.massiveGrowth.location).toBe('play area');
        });
    });
});
