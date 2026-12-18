const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const BotControllerHarm = require('../../../server/game/solo/BotControllerHarm');
const { BoardModel, evaluate, Weights } = require('../../../server/game/solo/BotEvaluation');

describe('Bot controller harm (controllerHarm)', function () {
    const setup = (botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blood-puppet', 'iron-worker'],
                    hand: ['playtime'],
                    dicepool: ['ceremonial', 'ceremonial', 'ceremonial', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'jessa-na-ni',
                    inPlay: ['blood-puppet', 'weeping-spirit', 'fire-archer'],
                    dicepool: ['ceremonial', 'ceremonial', 'charm', 'charm']
                }
            });
            this.bot = this.player2.player;
            this.ownPuppet = this.bot.unitsInPlay.find((c) => c.id === 'blood-puppet');
            this.theirPuppet = this.player1.player.unitsInPlay.find((c) => c.id === 'blood-puppet');
        };

    // the board's value to the bot without one of its units
    const without = (model, card) => {
        const copy = model.clone();
        copy.me.units = copy.me.units.filter((u) => u.card !== card);
        return copy;
    };

    describe('reading the cards', function () {
        beforeEach(setup('controllerHarm'));

        it("finds Blood Puppet's wound to its controller each round", function () {
            expect(BotControllerHarm.harmPerRound(this.ownPuppet)).toBe(1);
            expect(BotControllerHarm.harmPerRound(this.theirPuppet)).toBe(1);
            expect(BotControllerHarm.harmPerRound(this.fireArcher)).toBe(0);
        });

        it('finds Weeping Spirit does nothing for its controller', function () {
            expect(BotControllerHarm.idle(this.weepingSpirit)).toBe(true);
            expect(BotControllerHarm.idle(this.ownPuppet)).toBe(false);
            expect(BotControllerHarm.idle(this.fireArcher)).toBe(false);
        });

        it("counts Playtime's damage on the unit it is attached to, when it is used", function () {
            this.player1.play(this.playtime);
            this.player1.clickCard(this.fireArcher);
            expect(this.fireArcher.upgrades.length).toBe(1);
            expect(BotControllerHarm.harmPerRound(this.fireArcher)).toBe(
                BotControllerHarm.UseShare
            );
        });
    });

    describe('in the board evaluation', function () {
        it("counts the bot's Blood Puppet and Weeping Spirit against it", function () {
            setup('controllerHarm').call(this);
            const weights = { ...Weights, harmRounds: 2, idleUnit: 1 };
            const model = BoardModel.fromPlayer(this.bot);
            const value = evaluate(model, weights);
            expect(evaluate(without(model, this.ownPuppet), weights)).toBeGreaterThan(value);
            expect(evaluate(without(model, this.weepingSpirit), weights)).toBeGreaterThan(value);
            expect(evaluate(without(model, this.fireArcher), weights)).toBeLessThan(value);
        });

        it('counts them for the bot with the default profile', function () {
            setup('default').call(this);
            const model = BoardModel.fromPlayer(this.bot);
            const value = evaluate(model);
            expect(evaluate(without(model, this.ownPuppet))).toBeLessThan(value);
            expect(evaluate(without(model, this.weepingSpirit))).toBeLessThan(value);
        });

        it('counts a dead Blood Puppet as harming no more', function () {
            setup('controllerHarm').call(this);
            const weights = { ...Weights, harmRounds: 2, idleUnit: 1 };
            const model = BoardModel.fromPlayer(this.bot);
            const killed = model.clone();
            killed.me.units.find((u) => u.card === this.ownPuppet).damage = 2;
            expect(evaluate(killed, weights)).toBeGreaterThan(evaluate(model, weights));
        });
    });

    describe('choosing targets', function () {
        it("harms its own Blood Puppet and leaves the opponent's alone", function () {
            setup('controllerHarm').call(this);
            const policy = new BotChoicePolicy(this.bot);
            expect(policy.scoreCard(this.ownPuppet, 'harm', [])).toBeGreaterThan(0);
            expect(policy.scoreCard(this.theirPuppet, 'harm', [])).toBeLessThan(0);
            expect(policy.scoreCard(this.ironWorker, 'harm', [])).toBeGreaterThan(0);
        });

        it('harms the opposing Blood Puppet with the default profile', function () {
            setup('default').call(this);
            const policy = new BotChoicePolicy(this.bot);
            expect(policy.scoreCard(this.theirPuppet, 'harm', [])).toBeGreaterThan(0);
        });
    });
});
