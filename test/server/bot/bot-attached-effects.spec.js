const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot attached effects', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['hammer-knight'],
                dicepool: ['natural', 'natural']
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'xander-heartsblood',
                inPlay: ['iron-worker'],
                hand: ['star-prison', 'hostage', 'mach-bike', 'futility', 'fade-away'],
                dicepool: [
                    'astral',
                    'astral',
                    'illusion',
                    'illusion',
                    'artifice',
                    'artifice',
                    'natural',
                    'natural'
                ]
            }
        });
        this.bot = this.player2.player;
        this.policy = new BotChoicePolicy(this.bot);
        this.useProfile = (name) => (this.bot.profile = getProfile(name));
        this.scoreOf = (card) => {
            const scorer = new BotActionScorer(this.bot);
            return scorer.score(this.bot.getAllActions().find((a) => a.card === card));
        };
    });

    describe('judging an alteration with no printed stat change', function () {
        it('judges it by the effects it gives its unit', function () {
            // exhausted (and Hostage's cannot be attacked, a help outweighed)
            expect(this.policy.classifyAlteration(this.starPrison)).toBe('harm');
            expect(this.policy.classifyAlteration(this.hostage)).toBe('harm');
            // +1 attack, +2 life, quick strike; +1 attack, terrifying
            expect(this.policy.classifyAlteration(this.machBike)).toBe('help');
            expect(this.policy.classifyAlteration(this.futility)).toBe('help');
        });

        it('judges it harmful when its text destroys the unit (Fade Away)', function () {
            expect(this.policy.classifyAlteration(this.fadeAway)).toBe('harm');
        });

        it('leaves it neutral without the setting', function () {
            this.useProfile('attachedFlat');
            expect(this.policy.classifyAlteration(this.starPrison)).toBe('neutral');
            expect(this.policy.classifyAlteration(this.machBike)).toBe('neutral');
        });
    });

    describe('scoring the play of an alteration', function () {
        it('scores one that keeps an opposing unit exhausted above its costs', function () {
            expect(this.scoreOf(this.starPrison)).toBeGreaterThan(BotActionScorer.UnknownScore);
        });

        it('scores one that destroys the unit at the end of the round as removal', function () {
            // Fade Away on hammer knight (3/4), against Star Prison keeping it exhausted
            expect(this.scoreOf(this.fadeAway)).toBeGreaterThan(this.scoreOf(this.starPrison) + 3);
        });

        it('gives no bonus for an effect that helps the opposing unit', function () {
            // Hostage: exhausted like Star Prison; cannot be attacked helps hammer knight
            expect(this.scoreOf(this.hostage)).toBeCloseTo(this.scoreOf(this.starPrison), 5);
        });

        it("scores a helpful one by its changes to the bot's unit", function () {
            // iron worker (2/2) gains 1 attack and 2 life, and quick strike (a flat 2)
            const score = this.scoreOf(this.machBike);
            this.useProfile('attachedFlat');
            expect(this.scoreOf(this.machBike)).toBe(BotActionScorer.UnknownScore);
            expect(score).toBeGreaterThan(3);
        });
    });
});
