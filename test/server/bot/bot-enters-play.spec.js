const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');

// Durah's game 3: the bot played Old Salt with no unit on Durah's side for its Throw 1, as an
// ally's abilities each counted a flat point, whatever they would do. With entersPlayAbilities
// (on in default; experiment entersPlayFlat turns it off) the abilities that trigger as it
// comes into play are read.
describe('Bot scoring of an ally with an enters-play ability', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['fire-archer'],
                dicepool: ['natural', 'natural'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'saria-guideman',
                inPlay: [],
                hand: ['old-salt', 'anchornaut'],
                spellboard: [],
                dicepool: ['ceremonial', 'ceremonial', 'natural', 'natural']
            }
        });
        this.bot = this.player2.player;
        // Old Salt's and Anchornaut's scores with the profile
        this.scores = (profile) => {
            this.bot.profile = getProfile(profile);
            const scorer = new BotActionScorer(this.bot);
            const scoreOf = (card) =>
                scorer.score(this.bot.getAllActions().find((a) => a.card === card));
            return { oldSalt: scoreOf(this.oldSalt), anchornaut: scoreOf(this.anchornaut) };
        };
    });

    it('adds nothing for a Throw with nothing to hit', function () {
        this.player1.moveCard(this.fireArcher, 'discard');
        const flat = this.scores('entersPlayFlat');
        const read = this.scores('default');
        // the flat rule gives both a point for the Throw, their one ability
        expect(read.anchornaut).toBeCloseTo(flat.anchornaut - 1, 5);
        // Old Salt also loses a point of life to its own damage token
        expect(read.oldSalt).toBeCloseTo(flat.oldSalt - 2, 5);
    });

    it('counts the unit a Throw destroys', function () {
        const read = this.scores('default');
        this.player1.moveCard(this.fireArcher, 'discard');
        const empty = this.scores('default');
        // Fire Archer's value: attack 1 and life 1
        expect(read.anchornaut).toBeCloseTo(empty.anchornaut + 2, 5);
        expect(read.oldSalt).toBeCloseTo(empty.oldSalt + 2, 5);
    });
});
