const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotCoverage = require('../../../server/game/solo/BotCoverage');
const BotReroll = require('../../../server/game/solo/BotReroll');
const { BoardModel } = require('../../../server/game/solo/BotEvaluation');
const { getProfile } = require('../../../server/game/solo/BotProfile');
const Dice = require('../../../server/game/dice');

describe('Bot re-rolls and Keepsake', function () {
    beforeEach(function () {
        this.start = ({ levels, own, opposing = [], bot = {} }) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'rin-northfell',
                    inPlay: opposing,
                    dicepool: levels.map(() => 'natural')
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'victoria-glassfire',
                    dicepool: ['illusion', ...own.map(() => 'ceremonial')],
                    ...bot
                }
            });
            this.bot = this.player2.player;
            levels.forEach((level, i) => (this.player1.player.dice[i].level = level));
            const ceremonial = this.bot.dice.filter((d) => d.magic === 'ceremonial');
            own.forEach((level, i) => (ceremonial[i].level = level));
            // the die that pays for Surprise!
            this.bot.dice.find((d) => d.magic === 'illusion').level = 'class';
            // every die rolled comes up class
            this.rolls = spyOn(Dice, 'getRandomInt').and.returnValue(2);
        };
        this.scoreOf = (card, profile = 'default') => {
            this.bot.profile = getProfile(profile);
            const action = this.bot.getAllActions().find((a) => a.card === card);
            expect(action).toBeDefined();
            return new BotActionScorer(this.bot).score(action);
        };
        this.choose = () =>
            BotReroll.choose(
                this.bot,
                this.player1.player.dice,
                this.bot.dice.filter((d) => d.magic === 'ceremonial'),
                4,
                BoardModel.fromPlayer(this.bot)
            ).dice.map((d) => d.level);
    });

    afterEach(function () {
        BotCoverage.stop();
    });

    describe('Surprise!', function () {
        it("re-rolls the opponent's power and class dice and its own basic dice", function () {
            this.start({
                levels: ['basic', 'power', 'class', 'power', 'basic', 'class'],
                own: ['power', 'basic', 'basic', 'basic', 'basic']
            });
            this.player1.endTurn();
            // 4 of the opponent's and 4 of its own
            expect(this.rolls).toHaveBeenCalledTimes(8);
            const levels = this.player1.player.dice.map((d) => d.level).sort();
            expect(levels).toEqual(['basic', 'basic', 'class', 'class', 'class', 'class']);
            // its power die is kept
            expect(this.bot.dice.filter((d) => d.level === 'power').length).toBe(1);
        });

        it('stops when its own dice are worth more than the ones it spoils', function () {
            this.start({
                levels: ['power', 'class', 'class', 'class'],
                own: ['basic', 'power', 'power', 'power']
            });
            expect(this.choose()).toEqual(['power']);
        });

        it('is left unused when no die is worth re-rolling', function () {
            this.start({ levels: ['basic', 'basic'], own: ['power', 'power'] });
            expect(this.choose()).toEqual([]);
            expect(this.scoreOf(this.victoriaGlassfire)).toBeLessThan(0);
            expect(this.scoreOf(this.victoriaGlassfire, 'rerollsFlat')).toBe(1);
            this.player1.endTurn();
            expect(this.rolls).not.toHaveBeenCalled();
        });

        it('is read in full by the scorer', function () {
            this.start({ levels: ['power', 'power'], own: ['basic', 'basic'] });
            const coverage = BotCoverage.start();
            this.scoreOf(this.victoriaGlassfire);
            const entry = [...coverage.entries.values()].find((e) => e.id === 'victoria-glassfire');
            expect(entry.outcomes.read).toBe(1);
        });

        it('takes no more dice than it has left itself', function () {
            this.start({ levels: ['power', 'power', 'power', 'power'], own: ['basic', 'basic'] });
            this.player1.endTurn();
            expect(this.rolls).toHaveBeenCalledTimes(4);
        });

        it('re-rolls with no dice left of its own, without a stall', function () {
            this.start({ levels: ['power', 'power', 'power', 'power'], own: [] });
            this.player1.endTurn();
            expect(this.rolls).toHaveBeenCalledTimes(4);
            // both have passed, so the round went on to its end
            expect(this.player1).toHavePrompt('Select dice to keep');
        });
    });

    describe('Keepsake', function () {
        const levels = ['power', 'power', 'class', 'class', 'class', 'basic'];
        const own = ['basic', 'basic', 'basic', 'basic'];

        it('gains a token for each die Surprise! re-rolls', function () {
            this.start({ levels, own, bot: { spellboard: ['keepsake'] } });
            expect(this.scoreOf(this.victoriaGlassfire)).toBeGreaterThan(
                this.scoreOf(this.victoriaGlassfire, 'tokensIgnored') + 1.9
            );
            this.bot.profile = getProfile('default');
            this.player1.endTurn();
            expect(this.keepsake.status).toBe(4);
        });

        it('adds nothing to Surprise! once full', function () {
            this.start({ levels, own, bot: { spellboard: ['keepsake'] } });
            this.keepsake.tokens.status = 4;
            expect(this.scoreOf(this.victoriaGlassfire)).toBeCloseTo(
                this.scoreOf(this.victoriaGlassfire, 'tokensIgnored'),
                5
            );
        });

        it('is worth more to set out with Surprise! ready than used', function () {
            this.start({ levels, own, bot: { hand: ['keepsake'] } });
            const ready = this.scoreOf(this.keepsake);
            this.victoriaGlassfire.exhaust();
            const used = this.scoreOf(this.keepsake);
            expect(ready).toBeGreaterThan(used);
            expect(used).toBeGreaterThan(this.scoreOf(this.keepsake, 'tokensIgnored'));
        });

        it('is worth no more than another ready spell with nothing to fill it', function () {
            this.start({
                levels,
                own,
                bot: { phoenixborn: 'aradel-summergaard', hand: ['keepsake'] }
            });
            expect(this.scoreOf(this.keepsake)).toBe(this.scoreOf(this.keepsake, 'tokensIgnored'));
        });

        it('is set out before Surprise! is used, and filled the same turn', function () {
            this.start({ levels, own, bot: { hand: ['keepsake'] } });
            expect(this.scoreOf(this.victoriaGlassfire)).toBeLessThanOrEqual(0);
            this.player1.endTurn();
            expect(this.keepsake.location).toBe('spellboard');
            expect(this.keepsake.status).toBe(4);
        });

        it('waits for Keepsake when a better spell takes the first main action', function () {
            this.start({
                levels,
                own: ['power', 'power', 'power', 'basic', 'basic'],
                bot: {
                    hand: ['keepsake', 'summon-dread-wraith'],
                    archives: ['dread-wraith', 'dread-wraith', 'dread-wraith']
                }
            });
            this.player1.endTurn();
            expect(this.summonDreadWraith.location).toBe('spellboard');
            expect(this.rolls).not.toHaveBeenCalled();
            this.player1.endTurn();
            expect(this.keepsake.status).toBe(4);
        });
    });

    it('lowers a die with Shadow Spirit, filling Keepsake', function () {
        this.start({
            levels: ['power', 'basic'],
            own: [],
            bot: { inPlay: ['shadow-spirit'], spellboard: ['keepsake'] }
        });
        this.victoriaGlassfire.exhaust();
        this.player1.endTurn();
        expect(this.player1.player.dice.map((d) => d.level).sort()).toEqual(['basic', 'class']);
        expect(this.keepsake.status).toBe(1);
    });
});
