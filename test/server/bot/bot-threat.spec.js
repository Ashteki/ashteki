const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotThreat = require('../../../server/game/solo/BotThreat');
const {
    BoardModel,
    evaluate,
    lifeValue,
    modelUnitValue,
    Weights
} = require('../../../server/game/solo/BotEvaluation');

describe('Bot threat to its phoenixborn (pbThreat)', function () {
    const scale = { lifeValue, unitValue: (u) => modelUnitValue(u) };
    const setup = (botProfile, opposing, own = [], pbDamage = 0) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: opposing,
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'jessa-na-ni',
                    inPlay: own,
                    hand: [],
                    spellboard: ['summon-blood-puppet'],
                    archives: ['blood-puppet', 'blood-puppet'],
                    dicepool: ['ceremonial', 'ceremonial', 'ceremonial', 'ceremonial']
                }
            });
            this.bot = this.player2.player;
            this.jessaNaNi.tokens.damage = pbDamage;
            this.threat = () => {
                const model = BoardModel.fromPlayer(this.bot);
                return BotThreat.threat(model.me, model.opponent, scale);
            };
        };

    describe('the threat itself', function () {
        it('counts every ready attacker when the bot has no blockers', function () {
            setup('threat', ['iron-rhino', 'hammer-knight']).call(this);
            const threat = this.threat();
            expect(threat.damage).toBe(10);
            expect(threat.lethal).toBe(false);
            expect(threat.cost).toBeGreaterThan(10);
        });

        it('leaves out an exhausted attacker', function () {
            setup('threat', ['iron-rhino', 'hammer-knight']).call(this);
            this.ironRhino.exhaust();
            expect(this.threat().damage).toBe(3);
        });

        it('chump blocks the biggest attacker with a cheap unit', function () {
            setup('threat', ['iron-rhino', 'hammer-knight'], ['anchornaut']).call(this);
            const threat = this.threat();
            expect(threat.damage).toBe(3);
            expect(threat.lost).toBe(1);
        });

        it('blocks with a unit that survives the fight, losing nothing', function () {
            setup('threat', ['iron-worker'], ['hammer-knight']).call(this);
            const threat = this.threat();
            expect(threat.damage).toBe(0);
            expect(threat.lost).toBe(0);
        });

        it('counts a lethal attack as all the life and more', function () {
            setup('threat', ['iron-rhino', 'hammer-knight'], [], 12).call(this);
            const threat = this.threat();
            expect(threat.lethal).toBe(true);
            expect(threat.cost).toBe(lifeValue(7) + BotThreat.LethalMargin);
        });
    });

    describe('the swing at the top of next round', function () {
        const round = function () {
            return BotThreat.roundThreat(BoardModel.fromPlayer(this.bot), scale);
        };
        // who goes first next round: this round's second player
        const opponentFirstNext = function (yes) {
            this.player1.player.firstPlayer = !yes;
            this.bot.firstPlayer = yes;
        };

        beforeEach(setup('threat', ['iron-rhino', 'hammer-knight'], ['anchornaut']));

        it('counts attackers exhausted now, as they will be ready again', function () {
            opponentFirstNext.call(this, true);
            this.ironRhino.exhaust();
            this.hammerKnight.exhaust();
            const threat = round.call(this);
            expect(threat.when).toBe('next round');
            // Anchornaut chumps Iron Rhino; Hammer Knight's 3 gets through
            expect(threat.damage).toBe(3);
        });

        it('counts only next round once the opponent has passed', function () {
            opponentFirstNext.call(this, true);
            this.player1.player.passedMain = true;
            this.anchornaut.exhaust();
            // the bot's exhausted Anchornaut is ready again to chump next round
            expect(round.call(this).damage).toBe(3);
        });

        it('counts a share of it when the bot goes first next round', function () {
            this.player1.player.passedMain = true;
            opponentFirstNext.call(this, true);
            const full = round.call(this).cost;
            opponentFirstNext.call(this, false);
            expect(round.call(this).cost).toBeCloseTo(full * BotThreat.BotFirstShare, 5);
        });

        it('takes the attack this round when it costs more', function () {
            opponentFirstNext.call(this, false);
            const threat = round.call(this);
            expect(threat.when).toBe('now');
            expect(threat.damage).toBe(3);
        });
    });

    describe('in the evaluation', function () {
        beforeEach(setup('threat', ['iron-rhino'], ['anchornaut']));

        it('is taken off only with a threat share', function () {
            const model = BoardModel.fromPlayer(this.bot);
            const withThreat = { ...Weights, threatShare: 0.5 };
            expect(evaluate(model, withThreat)).toBeLessThan(evaluate(model));
        });

        it('makes killing an attacker worth more', function () {
            const model = BoardModel.fromPlayer(this.bot);
            const killed = model.clone();
            killed.opponent.units[0].damage = 4;
            const withThreat = { ...Weights, threatShare: 0.5 };
            expect(evaluate(killed, withThreat) - evaluate(model, withThreat)).toBeGreaterThan(
                evaluate(killed) - evaluate(model)
            );
        });
    });

    describe('Summon Blood Puppet with threatHarm', function () {
        const best = function () {
            const action = this.bot.getAllActions().find((a) => a.card === this.summonBloodPuppet);
            const scorer = new BotActionScorer(this.bot);
            return scorer.bestPlayerChoice(
                action.targets[0],
                action.createContext(this.bot),
                BoardModel.fromPlayer(this.bot)
            ).choice;
        };

        it('puts the puppet on its own battlefield to chump block a big attacker', function () {
            setup('threatHarm', ['iron-rhino'], [], 12).call(this);
            expect(best.call(this)).toBe('Mine');
        });

        it("puts it on the opponent's battlefield when nothing threatens", function () {
            setup('threatHarm', ['mist-spirit'], ['hammer-knight']).call(this);
            expect(best.call(this)).toBe("Opponent's");
        });

        it("puts it on the opponent's battlefield without pbThreat, whatever the threat", function () {
            setup('controllerHarm', ['iron-rhino'], [], 12).call(this);
            expect(best.call(this)).toBe("Opponent's");
        });
    });
});
