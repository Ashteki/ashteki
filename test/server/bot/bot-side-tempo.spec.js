describe('Bot side-action units with sideTempo', function () {
    const setup = (player1InPlay, botInPlay, botProfile, phoenixborn = 'aradel-summergaard') =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn,
                    inPlay: player1InPlay,
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: botInPlay,
                    spellboard: [],
                    hand: ['light-swordsman'],
                    // no charm die, so no Heart's Pull; no natural die, so no dice power
                    dicepool: ['divine', 'divine', 'illusion', 'illusion']
                }
            });
        };

    const attackers = (game) => game.attackState.battles.map((b) => b.attacker);

    // as in Durah's game: the best attack is Sonic Swordsman's on the Adaptodon, and Light
    // Swordsman (2/1) would only be blocked and killed in an attack on the phoenixborn
    describe('when the unit would not join the best attack', function () {
        const blockers = ['adaptodon', 'hammer-knight', 'iron-rhino'];

        describe('with default', function () {
            beforeEach(setup(blockers, ['sonic-swordsman'], 'default', 'harold-westraven'));

            it('plays it anyway, then attacks without it', function () {
                this.player1.endTurn();
                expect(this.lightSwordsman.location).toBe('play area');
                expect(this.game.attackState.target).toBe(this.adaptodon);
                expect(attackers(this.game)).toEqual([this.sonicSwordsman]);
            });
        });

        describe('with sideTempo', function () {
            beforeEach(setup(blockers, ['sonic-swordsman'], 'sideTempo', 'harold-westraven'));

            it('keeps it in hand and makes the same attack', function () {
                this.player1.endTurn();
                expect(this.lightSwordsman.location).toBe('hand');
                expect(this.game.attackState.target).toBe(this.adaptodon);
                expect(attackers(this.game)).toEqual([this.sonicSwordsman]);
            });
        });
    });

    describe('when the unit joins the best attack', function () {
        beforeEach(
            setup(
                ['adaptodon', 'galewind-hawk', 'iron-worker', 'blue-jaguar'],
                ['sonic-swordsman'],
                'sideTempo',
                'harold-westraven'
            )
        );

        it('plays it and attacks with it in the same turn', function () {
            this.player1.endTurn();
            expect(this.lightSwordsman.location).toBe('play area');
            expect(this.game.attackState.target).toBe(this.haroldWestraven);
            expect(attackers(this.game)).toContain(this.lightSwordsman);
        });
    });

    describe('when the bot would pass with the unit held', function () {
        // no unit to attack with, and Light Swordsman alone would only be blocked and killed
        beforeEach(setup(['hammer-knight', 'iron-rhino'], [], 'sideTempo'));

        it('plays it before passing, so its dice are not left unused', function () {
            this.player1.endTurn();
            expect(this.lightSwordsman.location).toBe('play area');
            expect(this.game.attackState).toBeFalsy();
        });
    });
});
