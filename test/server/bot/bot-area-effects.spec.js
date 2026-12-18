const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');
const { lifeValue, Weights } = require('../../../server/game/solo/BotEvaluation');

describe('Bot action scorer with areaEffects (default)', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'iron-worker', 'butterfly-monk'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'xander-heartsblood',
                inPlay: ['hammer-knight'],
                spellboard: [],
                hand: ['mist-typhoon', 'molten-gold', 'natures-wrath', 'one-hundred-blades'],
                deck: ['iron-worker', 'iron-worker'],
                dicepool: [
                    'illusion',
                    'natural',
                    'natural',
                    'natural',
                    'ceremonial',
                    'ceremonial',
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
        // dice spent and the card played
        this.costs = (dice) => dice * Weights.readyDie + 0.25;
    });

    it("counts damage to each of the opponent's units, and the draw after", function () {
        // anchornaut (0/1) and butterfly monk (1/1) destroyed, iron worker (2/2) loses 1 life,
        // and a card drawn (drawValue)
        expect(this.scoreOf(this.mistTyphoon)).toBeCloseTo(1 + 2 + 1 + 0.25 - this.costs(2), 5);
    });

    it('prefers damage to several units to a bigger hit on one', function () {
        // molten gold destroys iron worker: 4
        expect(this.scoreOf(this.mistTyphoon)).toBeGreaterThan(this.scoreOf(this.moltenGold));
    });

    it("counts damage to the bot's own units against it", function () {
        // the opponent loses 4, hammer knight (3/4) 1
        expect(this.scoreOf(this.naturesWrath)).toBeCloseTo(4 - 1 - this.costs(1), 5);
    });

    it("follows the 'then' steps of an area effect", function () {
        // 1 damage to the opponent's phoenixborn, then 1 to each of its units, then a draw
        const pbLife = this.aradelSummergaard.life - this.aradelSummergaard.damage;
        const pbDamage = lifeValue(pbLife) - lifeValue(pbLife - 1);
        expect(this.scoreOf(this.oneHundredBlades)).toBeCloseTo(
            pbDamage + 4 + 0.25 - this.costs(2),
            5
        );
    });

    it('scores an area effect that hits only its own units below zero', function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: [],
                dicepool: ['natural', 'natural'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'xander-heartsblood',
                inPlay: ['hammer-knight'],
                spellboard: [],
                hand: ['natures-wrath'],
                dicepool: ['natural', 'natural']
            }
        });
        this.bot = this.player2.player;
        this.scorer = new BotActionScorer(this.bot);
        // hammer knight (3/4) loses 1 life
        // (the card from this setup: the named properties keep the first setup's cards)
        expect(this.scoreOf(this.bot.hand[0])).toBeCloseTo(-1 - this.costs(1), 5);
    });

    it('leaves area effects unscored without the setting', function () {
        this.bot.profile = { ...getProfile('areaFlat'), thenSteps: false };
        expect(this.scoreOf(this.mistTyphoon)).toBe(BotActionScorer.UnknownScore);
    });
});
