// nosuchmethod's feedback (2026-12-23): the bot had 5 Raptor Hatchlings (0/1, Group Tactics 2)
// out and did not attack at all. The attack planner left out every unit with no attack, so it
// never saw that 3 or more attackers give each hatchling 2 attack
describe('Bot attacks with Group Tactics', function () {
    const setup = (player1InPlay, botInPlay, botProfile = 'default') =>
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
                    // no charm die, so no Heart's Pull; no natural power die, so no dice power
                    dicepool: ['illusion', 'illusion', 'illusion', 'illusion']
                }
            });
        };

    const hatchlings = (test) =>
        test.player2.player.unitsInPlay.filter((u) => u.id === 'raptor-hatchling');

    describe('with 3 hatchlings and no blockers', function () {
        beforeEach(setup([], ['raptor-hatchling', 'raptor-hatchling', 'raptor-hatchling']));

        it('attacks the phoenixborn with all 3, each with 2 attack', function () {
            this.player1.endTurn();
            expect(hatchlings(this).every((u) => u.exhausted)).toBe(true);
            expect(this.aradelSummergaard.damage).toBe(6);
        });

        it('scores the attack by the attack group tactics gives', function () {
            const player = this.player2.player;
            const planner = player.botController.turnPolicy.attackPlanner(player.profile);
            const attack = planner.chooseAttack();
            expect(attack.target).toBe(this.aradelSummergaard);
            expect(attack.attackers.length).toBe(3);
            // the cards themselves, not stand-ins, so the attack can be declared
            expect(attack.attackers.every((u) => hatchlings(this).includes(u))).toBe(true);
        });
    });

    describe('with 3 hatchlings and groupTacticsIgnored', function () {
        beforeEach(
            setup(
                [],
                ['raptor-hatchling', 'raptor-hatchling', 'raptor-hatchling'],
                'groupTacticsIgnored'
            )
        );

        it('does not attack, as before groupTactics', function () {
            this.player1.endTurn();
            expect(hatchlings(this).some((u) => u.exhausted)).toBe(false);
            expect(this.aradelSummergaard.damage).toBe(0);
        });
    });

    describe('with 2 hatchlings', function () {
        beforeEach(setup([], ['raptor-hatchling', 'raptor-hatchling']));

        it('does not attack: 2 attackers get no group tactics', function () {
            const player = this.player2.player;
            const planner = player.botController.turnPolicy.attackPlanner(player.profile);
            expect(planner.chooseAttack()).toBe(null);
        });
    });

    describe('with 2 hatchlings and another unit', function () {
        // Iron Worker is 2/2: with the hatchlings as the 3 attackers, 2 + 2 + 2 damage
        beforeEach(setup([], ['iron-worker', 'raptor-hatchling', 'raptor-hatchling']));

        it('attacks with all 3', function () {
            this.player1.endTurn();
            expect(this.ironWorker.exhausted).toBe(true);
            expect(hatchlings(this).every((u) => u.exhausted)).toBe(true);
            expect(this.aradelSummergaard.damage).toBe(this.ironWorker.attack + 4);
        });
    });
});
