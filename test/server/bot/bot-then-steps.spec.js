const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotCoverage = require('../../../server/game/solo/BotCoverage');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot scorer then steps', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut'],
                dicepool: ['natural', 'natural'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'xander-heartsblood',
                inPlay: [],
                spellboard: ['summon-gilder', 'summon-squall-stallion', 'summon-spark-drone'],
                archives: ['gilder', 'gilder', 'squall-stallion', 'spark-drone'],
                dicepool: [
                    'natural',
                    'natural',
                    'sympathy',
                    'sympathy',
                    'artifice',
                    'artifice',
                    'charm',
                    'charm'
                ]
            }
        });
        this.bot = this.player2.player;
        this.scoreOf = (card, profile) => {
            this.bot.profile = getProfile(profile);
            const scorer = new BotActionScorer(this.bot);
            return scorer.score(this.bot.getAllActions().find((a) => a.card === card));
        };
    });

    afterEach(function () {
        BotCoverage.stop();
    });

    it('counts a damage target after a summon (Summon Gilder)', function () {
        // the 1 damage kills anchornaut (0/1)
        expect(this.scoreOf(this.summonGilder, 'default')).toBeGreaterThan(
            this.scoreOf(this.summonGilder, 'thenFlat')
        );
    });

    it('counts a summon after a draw (Summon Squall Stallion)', function () {
        expect(this.scoreOf(this.summonSquallStallion, 'default')).toBeGreaterThan(
            this.scoreOf(this.summonSquallStallion, 'thenFlat') + 1
        );
    });

    it('counts a card drawn at drawValue, not as a card in hand', function () {
        const full = this.scoreOf(this.summonSquallStallion, 'drawFull');
        expect(this.scoreOf(this.summonSquallStallion, 'default')).toBeCloseTo(full - 0.75, 5);
    });

    it('reads the then steps it follows, with no gap left', function () {
        BotCoverage.start();
        this.scoreOf(this.summonGilder, 'default');
        this.scoreOf(this.summonSquallStallion, 'default');
        const summary = BotCoverage.stop().summary();
        expect(summary.cards.map((c) => [c.card, c.usual])).toEqual(
            jasmine.arrayWithExactContents([
                ['Summon Gilder', 'read'],
                ['Summon Squall Stallion', 'read']
            ])
        );
    });

    it('leaves out a then step whose condition does not hold (Summon Spark Drone)', function () {
        // uncharged: no dice change follows the summon, so nothing is left unread
        BotCoverage.start();
        this.scoreOf(this.summonSparkDrone, 'default');
        expect(BotCoverage.stop().summary().cards[0].usual).toBe('read');

        BotCoverage.start();
        this.scoreOf(this.summonSparkDrone, 'thenFlat');
        expect(BotCoverage.stop().summary().cards[0].gaps).toEqual({
            'then step left out': 1
        });
    });
});
