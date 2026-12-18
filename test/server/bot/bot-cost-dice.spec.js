const BotCostDice = require('../../../server/game/solo/BotCostDice');

describe('Bot cost dice (planCostDice)', function () {
    describe('choosing from a pool', function () {
        const die = (magic, level) => ({ magic, level, exhausted: false });

        it('pays a basic cost with the die the rest of the plan needs least', function () {
            const natural = die('natural', 'class');
            const charm = die('charm', 'class');
            const plan = [{ weight: 3, diceReq: [{ count: 1, level: 'class', magic: 'natural' }] }];

            const dice = BotCostDice.choose(
                [natural, charm],
                [{ count: 1, level: 'basic' }],
                plan,
                [natural]
            );
            expect(dice).toEqual([charm]);
        });

        it('pays a class cost with a class die, keeping the power die the plan needs', function () {
            const power = die('natural', 'power');
            const classDie = die('natural', 'class');
            const plan = [{ weight: 2, diceReq: [{ count: 1, level: 'power', magic: 'natural' }] }];

            const dice = BotCostDice.choose(
                [power, classDie],
                [{ count: 1, level: 'class', magic: 'natural' }],
                plan,
                [power]
            );
            expect(dice).toEqual([classDie]);
        });

        it('chooses an either/or cost by the plan', function () {
            const natural = die('natural', 'power');
            const charm = die('charm', 'power');
            const plan = [{ weight: 2, diceReq: [{ count: 1, level: 'power', magic: 'natural' }] }];

            const dice = BotCostDice.choose(
                [natural, charm],
                [
                    [
                        { count: 1, level: 'power', magic: 'natural' },
                        { count: 1, level: 'power', magic: 'charm' }
                    ]
                ],
                plan,
                [natural]
            );
            expect(dice).toEqual([charm]);
        });

        it('keeps the dice chosen otherwise when the plan gains nothing', function () {
            const natural = die('natural', 'basic');
            const charm = die('charm', 'basic');

            const dice = BotCostDice.choose(
                [natural, charm],
                [{ count: 1, level: 'basic' }],
                [],
                [natural]
            );
            expect(dice).toEqual([natural]);
        });

        it('keeps back reserved dice before serving the plan', function () {
            const natural = die('natural', 'power');
            const charm = die('charm', 'power');
            const plan = [{ weight: 5, diceReq: [{ count: 1, level: 'power', magic: 'natural' }] }];

            const dice = BotCostDice.choose(
                [natural, charm],
                [{ count: 1, level: 'basic' }],
                plan,
                [natural],
                [charm]
            );
            expect(dice).toEqual([natural]);
        });
    });

    describe('in a game', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'costDice',
                    phoenixborn: 'saria-guideman',
                    hand: ['anchornaut', 'molten-gold'],
                    dicepool: ['natural', 'charm', 'natural']
                }
            });
            this.bot = this.player2.player;
            this.bot.dice.forEach((d) => (d.level = 'class'));
            this.game.activePlayer = this.bot;
            const policy = this.bot.botController.turnPolicy;
            policy.costPlan = BotCostDice.plan(
                policy.wantedActions(this.bot.getAllActions({ ignoreDiceCost: true }), {
                    has: () => false
                }),
                this.bot
            );
        });

        it('pays a basic cost with the die Molten Gold does not need', function () {
            const charm = this.bot.dice.find((d) => d.magic === 'charm');
            const dice = this.bot.chooseCostDice([{ count: 1, level: 'basic' }], {
                source: this.anchornaut
            });
            expect(dice).toEqual([charm]);
        });

        it('pays with the first matching die without the setting', function () {
            this.bot.profile = { ...this.bot.profile, planCostDice: false };
            const dice = this.bot.chooseCostDice([{ count: 1, level: 'basic' }], {
                source: this.anchornaut
            });
            expect(dice[0].magic).toBe('natural');
        });

        it("leaves the plan alone in the opponent's turn", function () {
            this.game.activePlayer = this.player1.player;
            const dice = this.bot.chooseCostDice([{ count: 1, level: 'basic' }], {
                source: this.anchornaut
            });
            expect(dice[0].magic).toBe('natural');
        });
    });
});
