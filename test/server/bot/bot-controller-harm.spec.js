const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const BotControllerHarm = require('../../../server/game/solo/BotControllerHarm');
const { getProfile } = require('../../../server/game/solo/BotProfile');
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
    describe('choosing a battlefield for a summon (playerTargets)', function () {
        const summonSetup = (botProfile, opposing = ['iron-worker']) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        inPlay: opposing,
                        dicepool: ['natural', 'natural', 'charm', 'charm']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        botProfile,
                        phoenixborn: 'jessa-na-ni',
                        inPlay: [],
                        hand: [],
                        spellboard: ['summon-blood-puppet'],
                        archives: ['blood-puppet', 'blood-puppet', 'weeping-spirit'],
                        dicepool: ['ceremonial', 'ceremonial', 'ceremonial', 'ceremonial']
                    }
                });
                this.bot = this.player2.player;
                this.scorer = new BotActionScorer(this.bot);
                this.summon = this.bot
                    .getAllActions()
                    .find((a) => a.card === this.summonBloodPuppet);
                this.target = this.summon.targets[0];
            };

        describe('with the default profile', function () {
            beforeEach(summonSetup('default'));

            it('leaves the target unread', function () {
                expect(this.scorer.score(this.summon)).toBe(BotActionScorer.UnknownScore);
            });
        });

        describe('with controllerHarm', function () {
            beforeEach(summonSetup('controllerHarm'));

            it("puts the Blood Puppet on the opponent's battlefield", function () {
                const context = this.summon.createContext(this.bot);
                const best = this.scorer.bestPlayerChoice(
                    this.target,
                    context,
                    BoardModel.fromPlayer(this.bot)
                );
                expect(best.choice).toBe("Opponent's");
                expect(best.score).toBeGreaterThan(0);
                expect(this.scorer.score(this.summon)).toBeGreaterThan(
                    BotActionScorer.UnknownScore
                );
            });

            it("scores nothing when the opponent's battlefield is full", function () {
                const context = this.summon.createContext(this.bot);
                const model = BoardModel.fromPlayer(this.bot);
                const worker = model.opponent.units[0];
                for (
                    let i = model.opponent.units.length;
                    i < this.aradelSummergaard.battlefield;
                    i++
                ) {
                    model.opponent.units.push({ ...worker });
                }

                const best = this.scorer.bestPlayerChoice(this.target, context, model);
                expect(best.choice).toBe("Opponent's");
                expect(best.score).toBe(0);
            });

            it("answers the prompt with the opponent's battlefield", function () {
                this.player1.endTurn();
                expect(
                    this.player1.player.unitsInPlay.filter((c) => c.id === 'blood-puppet').length
                ).toBe(1);
                expect(this.bot.unitsInPlay.length).toBe(0);
            });

            it('reads Weeping Spirit as idle before it is in play', function () {
                const spirit = this.bot.archives.find((c) => c.id === 'weeping-spirit');
                expect(BotControllerHarm.idle(spirit)).toBe(true);
            });

            it('answers the prompt with the battlefield it scored best', function () {
                // without counting the harm, a puppet is a 0/2 blocker worth having
                this.bot.profile = { ...getProfile('controllerHarm'), controllerHarm: 0 };
                this.player1.endTurn();
                expect(this.bot.unitsInPlay.map((c) => c.id)).toEqual(['blood-puppet']);
            });
        });

        describe("with the opponent's battlefield full", function () {
            // Aradel's battlefield holds 8
            beforeEach(summonSetup('controllerHarm', new Array(8).fill('iron-worker')));

            it('does not summon', function () {
                this.player1.endTurn();
                expect(this.summonBloodPuppet.exhausted).toBe(false);
                expect(this.bot.unitsInPlay.length).toBe(0);
            });

            it('summons onto it with the default profile, for nothing', function () {
                this.bot.profile = getProfile('default');
                this.player1.endTurn();
                expect(this.summonBloodPuppet.exhausted).toBe(true);
                expect(this.player1.player.unitsInPlay.length).toBe(8);
            });
        });
    });
    describe('Blood Puppet and Blood Puppeteer in the action scorer', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'controllerHarm',
                    phoenixborn: 'jessa-na-ni',
                    inPlay: ['blood-puppet'],
                    hand: ['blood-puppeteer'],
                    archives: ['blood-puppet'],
                    dicepool: ['ceremonial', 'ceremonial', 'natural', 'natural']
                }
            });
            this.bot = this.player2.player;
            this.puppet = this.bot.unitsInPlay[0];
            this.scoreWith = (settings, card, title) => {
                this.bot.profile = { ...getProfile('controllerHarm'), ...settings };
                const action = this.bot
                    .getAllActions()
                    .find((a) => a.card === card && (!title || a.title === title));
                return new BotActionScorer(this.bot).score(action);
            };
        });

        it("reads Self Inflict's damage to the puppet itself", function () {
            const fresh = this.scoreWith({}, this.puppet, 'Self Inflict');
            this.puppet.addToken('damage', 1);
            const finishing = this.scoreWith({}, this.puppet, 'Self Inflict');
            // finishing off its own puppet ends the wounds; the first damage only costs
            expect(finishing).toBeGreaterThan(0);
            expect(fresh).toBeLessThan(finishing);
            expect(this.scoreWith({ fixedTargets: false }, this.puppet, 'Self Inflict')).toBe(
                BotActionScorer.UnknownScore
            );
        });

        it("counts Stitch's puppet when Blood Puppeteer is played", function () {
            // with enters-play abilities counted flat, as playerTargets was written for
            const flat = { entersPlayAbilities: false };
            const plain = { ...flat, controllerHarm: 0, fixedTargets: false };
            // a 0/2 puppet is worth having when its harm is not counted
            expect(
                this.scoreWith({ ...plain, playerTargets: true }, this.bloodPuppeteer)
            ).toBeGreaterThan(
                this.scoreWith({ ...plain, playerTargets: false }, this.bloodPuppeteer)
            );
            // and costs when it is
            expect(this.scoreWith(flat, this.bloodPuppeteer)).toBeLessThan(
                this.scoreWith({ ...flat, playerTargets: false }, this.bloodPuppeteer)
            );
        });

        it('reads Stitch with entersPlayAbilities, the puppet and its harm', function () {
            // Stitch read as an ability: the puppet counts whether or not playerTargets is on,
            // and its harm counts against it
            expect(
                this.scoreWith({ controllerHarm: 0, playerTargets: false }, this.bloodPuppeteer)
            ).toBeGreaterThan(this.scoreWith({}, this.bloodPuppeteer));
        });
    });
    describe("a Blood Puppet the opponent summons onto the bot's battlefield", function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    spellboard: ['summon-blood-puppet'],
                    archives: ['blood-puppet'],
                    dicepool: ['ceremonial', 'ceremonial', 'natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'controllerHarm',
                    phoenixborn: 'jessa-na-ni',
                    inPlay: ['iron-worker'],
                    hand: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                }
            });
            this.bot = this.player2.player;
            this.player1.clickCard(this.summonBloodPuppet);
            this.player1.clickPrompt('Summon Blood Puppet');
            this.player1.clickPrompt("Opponent's");
        });

        it("is the bot's to bear: its harm falls on the bot's phoenixborn", function () {
            expect(this.bloodPuppet.controller).toBe(this.bot);
            expect(this.bloodPuppet.owner).toBe(this.player1.player);
            expect(BotControllerHarm.harmPerRound(this.bloodPuppet)).toBe(1);
            // a cost to the bot in its evaluation, and one it is glad to harm
            const model = BoardModel.fromPlayer(this.bot);
            const weights = { ...Weights, harmRounds: 2, idleUnit: 1 };
            expect(evaluate(without(model, this.bloodPuppet), weights)).toBeGreaterThan(
                evaluate(model, weights)
            );
            expect(
                new BotChoicePolicy(this.bot).scoreCard(this.bloodPuppet, 'harm', [])
            ).toBeGreaterThan(0);
        });

        it('is the bot that may use Self Inflict on it, and wants to finish it off', function () {
            this.bloodPuppet.addToken('damage', 1);
            const action = this.bot
                .getAllActions()
                .find((a) => a.card === this.bloodPuppet && a.title === 'Self Inflict');
            expect(action).toBeDefined();
            expect(new BotActionScorer(this.bot).score(action)).toBeGreaterThan(0);
        });
    });
});
