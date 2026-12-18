const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotCoverage = require('../../../server/game/solo/BotCoverage');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot scorer resolving dice powers', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['hammer-knight'],
                dicepool: ['natural']
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'arren-frostpeak',
                inPlay: ['iron-worker'],
                hand: ['blessing-of-lightning'],
                dicepool: ['divine', 'divine', 'divine', 'astral', 'astral', 'natural']
            }
        });
        this.bot = this.player2.player;
        this.exhaust = (magic, count) =>
            this.bot.dice
                .filter((d) => d.magic === magic)
                .slice(0, count)
                .forEach((d) => d.exhaust());
        this.scoreOf = (card, profile = 'default') => {
            this.bot.profile = getProfile(profile);
            const scorer = new BotActionScorer(this.bot);
            return scorer.score(this.bot.getAllActions().find((a) => a.card === card));
        };
    });

    afterEach(function () {
        BotCoverage.stop();
    });

    it("counts each divine die's +1 attack (Blessing of Lightning)", function () {
        this.exhaust('divine', 2);
        // two dice, +1 attack each, against its card and die
        expect(this.scoreOf(this.blessingOfLightning)).toBeCloseTo(2 - 0.25 - 0.4, 5);
        expect(this.scoreOf(this.blessingOfLightning, 'resolveFlat')).toBe(
            BotActionScorer.UnknownScore
        );
    });

    it('scores it as doing nothing with no exhausted divine die', function () {
        expect(this.scoreOf(this.blessingOfLightning)).toBeLessThan(0);
    });

    it("counts an astral die placed on the phoenixborn the card names (Arren's Ascend)", function () {
        this.exhaust('astral', 1);
        const withDie = this.scoreOf(this.arrenFrostpeak);
        this.bot.dice.forEach((d) => d.ready());
        expect(withDie).toBeGreaterThan(this.scoreOf(this.arrenFrostpeak));
    });

    it('reads the powers, with no gap left', function () {
        this.exhaust('divine', 2);
        this.exhaust('astral', 1);
        BotCoverage.start();
        this.scoreOf(this.blessingOfLightning);
        this.scoreOf(this.arrenFrostpeak);
        const summary = BotCoverage.stop().summary();
        expect(summary.cards.map((c) => [c.card, c.usual])).toEqual(
            jasmine.arrayWithExactContents([
                ['Blessing of Lightning', 'read'],
                ['Arren Frostpeak', 'read']
            ])
        );
    });
});
