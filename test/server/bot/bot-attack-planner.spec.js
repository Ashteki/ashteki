const { abilityCount } = require('../../../server/game/solo/BotCombat');

describe('Bot attacks with plannedAttack', function () {
    const setup = (player1InPlay, botInPlay, botProfile = 'default', botHand = []) =>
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
                    phoenixborn: 'saria-guideman',
                    inPlay: botInPlay,
                    spellboard: [],
                    hand: botHand,
                    // no charm die, so no Heart's Pull; no natural power die, so no dice power
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        };

    describe('with no blockers in the way', function () {
        beforeEach(setup([], ['hammer-knight', 'iron-worker']));

        it('attacks the phoenixborn with every unit', function () {
            this.player1.endTurn();
            expect(this.aradelSummergaard.damage).toBe(5);
            expect(this.hammerKnight.exhausted).toBe(true);
            expect(this.ironWorker.exhausted).toBe(true);
        });
    });

    describe('when its only attacker would be chump blocked', function () {
        beforeEach(setup(['anchornaut'], ['hammer-knight']));

        it('attacks the chump blocker instead of the phoenixborn', function () {
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.anchornaut);
            expect(this.hammerKnight.isAttacker).toBe(true);
        });
    });

    describe('choosing between units that differ only in their abilities', function () {
        // Mist Spirit and Frost Frog are both 1/1, and Frost Frog has an ability. Either
        // would chump block the 4-attack Gorrenrock Brawler, so attacking the phoenixborn only
        // kills a blocker. Aradel has guarded this round, so cannot guard the unit attacked
        describe('with the default profile', function () {
            beforeEach(setup(['mist-spirit', 'frost-frog'], ['gorrenrock-brawler']));

            it('sees no difference and attacks the first', function () {
                this.aradelSummergaard.usedGuardThisRound = true;
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.mistSpirit);
            });
        });

        describe('with unitAbilityValue', function () {
            beforeEach(
                setup(['mist-spirit', 'frost-frog'], ['gorrenrock-brawler'], 'unitAbilities')
            );

            it('attacks the unit with an ability', function () {
                this.aradelSummergaard.usedGuardThisRound = true;
                this.player1.endTurn();
                expect(this.game.attackState.target).toBe(this.frostFrog);
            });
        });
    });

    describe('choosing between units whose only ability is spent when they enter play', function () {
        // Light Bringer's ability triggers as it enters play, and Swift Messenger's other one
        // only works from hand, so neither counts once they are in play
        beforeEach(
            setup(
                ['mist-spirit', 'light-bringer', 'swift-messenger'],
                ['gorrenrock-brawler'],
                'unitAbilities'
            )
        );

        it('counts no abilities for them and attacks the first', function () {
            expect(abilityCount(this.lightBringer)).toBe(0);
            expect(abilityCount(this.swiftMessenger)).toBe(0);
            this.aradelSummergaard.usedGuardThisRound = true;
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.mistSpirit);
        });
    });

    describe('when the phoenixborn attack would be lethal', function () {
        beforeEach(setup(['iron-worker'], ['hammer-knight', 'mist-spirit']));

        it('attacks the phoenixborn', function () {
            this.aradelSummergaard.tokens.damage = 15;
            this.player1.endTurn();
            expect(this.game.attackState.target).toBe(this.aradelSummergaard);
        });
    });

    describe('with a natural power die and a chump blocker in the way', function () {
        beforeEach(function () {
            setup(['anchornaut'], ['hammer-knight']).call(this);
            this.player2.dicepool[0].magic = 'natural';
            this.player2.dicepool[0].level = 'power';
        });

        it('clears the blocker with the die power, then attacks the phoenixborn', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('discard');
            expect(this.aradelSummergaard.damage).toBe(3);
        });
    });

    describe('with an ally it could play instead', function () {
        const setupWithAlly = (botProfile) =>
            setup([], ['hammer-knight', 'iron-worker'], botProfile, ['blackcloud-ninja']);

        describe('without attackWeight (attackLate)', function () {
            beforeEach(setupWithAlly('attackLate'));

            it('plays the ally, which uses its main action, and does not attack', function () {
                this.player1.endTurn();
                expect(this.blackcloudNinja.location).toBe('play area');
                expect(this.aradelSummergaard.damage).toBe(0);
            });
        });

        describe('with attackWeight (default)', function () {
            beforeEach(setupWithAlly('default'));

            it('attacks first, when the attack scores more than the ally', function () {
                this.player1.endTurn();
                expect(this.aradelSummergaard.damage).toBe(5);
                expect(this.blackcloudNinja.location).toBe('hand');
            });
        });
    });
});
