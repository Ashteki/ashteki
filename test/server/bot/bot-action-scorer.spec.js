const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');
const {
    BoardModel,
    evaluate,
    lifeValue,
    diceCost,
    Weights
} = require('../../../server/game/solo/BotEvaluation');

describe('Bot board evaluation', function () {
    it('counts the last points of phoenixborn life for more', function () {
        expect(lifeValue(2) - lifeValue(1)).toBeGreaterThan(lifeValue(20) - lifeValue(19));
        expect(lifeValue(0)).toBeLessThan(-100);
    });

    describe('on a board', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'xander-heartsblood',
                    inPlay: ['hammer-knight'],
                    spellboard: ['summon-frostback-bear'],
                    archives: ['frostback-bear'],
                    dicepool: ['natural', 'natural']
                }
            });
            this.bot = this.player2.player;
        });

        it('judges the board for the side it is made for', function () {
            const forBot = evaluate(BoardModel.fromPlayer(this.bot));
            const forOpponent = evaluate(BoardModel.fromPlayer(this.player1.player));
            expect(forBot).toBeCloseTo(-forOpponent, 5);
        });

        it('counts a unit as worth more when it is unexhausted', function () {
            const before = evaluate(BoardModel.fromPlayer(this.bot));
            this.hammerKnight.exhaust();
            expect(evaluate(BoardModel.fromPlayer(this.bot))).toBeLessThan(before);
        });

        it("counts the dice in an ally's play cost", function () {
            // 1 ceremonial power, 1 natural class, 1 basic
            expect(diceCost(this.hammerKnight)).toBe(3);
        });

        it("counts a conjuration's summon cost", function () {
            const bear = this.bot.archives.find((c) => c.id === 'frostback-bear');
            expect(diceCost(bear)).toBe(2);
        });

        it('adds the dice a unit cost only when weighted', function () {
            const model = BoardModel.fromPlayer(this.bot);
            const unweighted = evaluate(model);
            const weighted = evaluate(model, { ...Weights, unitDice: 1 });
            // hammer knight (3 dice) against iron worker (2: 1 ceremonial class, 1 basic)
            expect(weighted - unweighted).toBeCloseTo(3 - diceCost(this.ironWorker), 5);
        });

        it('adds the abilities a unit has only when weighted', function () {
            const model = BoardModel.fromPlayer(this.bot);
            const unweighted = evaluate(model);
            const weighted = evaluate(model, { ...Weights, unitAbility: 1 });
            // hammer knight (Alert, Aftershock) against iron worker (its draw effect)
            expect(model.me.units[0].abilities).toBe(2);
            expect(model.opponent.units[0].abilities).toBe(1);
            expect(weighted - unweighted).toBeCloseTo(1, 5);
        });
    });
});

describe('Bot action scorer', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['iron-worker'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                // the flat ready spell values; summonUses is tested below
                botProfile: 'summonFlat',
                phoenixborn: 'xander-heartsblood',
                inPlay: ['anchornaut'],
                spellboard: ['summon-frostback-bear'],
                hand: ['molten-gold', 'hammer-knight', 'blood-chains', 'root-armor'],
                archives: ['frostback-bear'],
                dicepool: [
                    'natural',
                    'natural',
                    'ceremonial',
                    'ceremonial',
                    'divine',
                    'divine',
                    'charm',
                    'charm'
                ]
            }
        });
        this.bot = this.player2.player;
        this.scorer = new BotActionScorer(this.bot);
        this.scoreOf = (card) => {
            const action = this.bot.getAllActions().find((a) => a.card === card);
            return this.scorer.score(action);
        };
    });

    it('scores damage that destroys a unit above its costs', function () {
        // 3 wounds destroy iron worker (2/2): its value, less two dice and the card
        expect(this.scoreOf(this.moltenGold)).toBeCloseTo(4 - 2 * Weights.readyDie - 0.25, 5);
    });

    it('scores an ally by its attack, life and abilities', function () {
        expect(this.scoreOf(this.hammerKnight)).toBeGreaterThan(this.scoreOf(this.moltenGold));
    });

    it('scores a summon by the conjuration it puts into play', function () {
        // frostback bear (2/3) for 2 dice
        expect(this.scoreOf(this.summonFrostbackBear)).toBeCloseTo(5 - 2 * Weights.readyDie, 5);
    });

    it('scores a summon with nothing left to summon below zero', function () {
        this.bot.archives.forEach((c) => this.bot.moveCard(c, 'purged'));
        expect(this.scoreOf(this.summonFrostbackBear)).toBeLessThan(0);
    });

    it("leaves a sacrifice with a 'then' effect unscored without thenSteps", function () {
        this.bot.profile = getProfile('thenFlat');
        expect(this.scoreOf(this.bloodChains)).toBe(BotActionScorer.UnknownScore);
    });

    it("scores an alteration by its printed changes to the unit's stats", function () {
        expect(this.scoreOf(this.rootArmor)).toBeGreaterThan(0);
    });

    describe('with summonUses (default)', function () {
        beforeEach(function () {
            this.defaultSummon = this.scoreOf(this.summonFrostbackBear);
            this.bot.profile = getProfile('default');
            const abilities = this.frostbackBear.abilities;
            this.bearAbilities = Math.min(
                2,
                abilities.actions.length +
                    abilities.reactions.length +
                    abilities.persistentEffects.length
            );
            // frostback bear (2/3) and its abilities, for the 2 dice the summon costs
            this.perUse = 5 + this.bearAbilities - 2 * Weights.readyDie;
        });

        it("counts the conjuration's abilities and that the use is lost if not taken", function () {
            expect(this.scoreOf(this.summonFrostbackBear)).toBeCloseTo(
                this.defaultSummon + this.bearAbilities + 1,
                5
            );
        });

        it('values a summon spell by its uses over the rounds left, one per copy', function () {
            // one bear in archives: one use, half counted
            expect(this.scorer.summonUsesValue(this.summonFrostbackBear)).toBeCloseTo(
                this.perUse * 0.5,
                5
            );
            this.bot.moveCard(this.frostbackBear, 'purged');
            expect(this.scorer.summonUsesValue(this.summonFrostbackBear)).toBe(0);
        });

        it('counts fewer uses later in the game', function () {
            this.game.round = 4;
            this.bot.archives.push(...this.bot.archives.map((c) => c));
            expect(this.scorer.summonUsesValue(this.summonFrostbackBear)).toBeCloseTo(
                this.perUse * 0.5,
                5
            );
            this.game.round = 1;
            expect(this.scorer.summonUsesValue(this.summonFrostbackBear)).toBeCloseTo(
                this.perUse * 2 * 0.5,
                5
            );
        });
    });
});

describe('Bot turns with scoredActions (default profile)', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['iron-worker'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'xander-heartsblood',
                inPlay: [],
                spellboard: ['summon-frostback-bear'],
                hand: ['molten-gold'],
                archives: [],
                dicepool: ['natural', 'natural', 'ceremonial', 'ceremonial']
            }
        });
    });

    it('takes the best action and skips one that does nothing', function () {
        this.player1.endTurn();
        expect(this.ironWorker.location).toBe('discard');
        // no frostback bear left to summon, so the spell stays unused and its dice unspent
        expect(this.summonFrostbackBear.exhausted).toBe(false);
    });
});
