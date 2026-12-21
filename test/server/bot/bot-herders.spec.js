const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');

// nosuchmethod's games (2026-12-21): the bot played Raptor and Ptera Herders onto a battlefield
// with room for one unit, and got no hatchling. Without playerTargets the scorer looked for room
// on the battlefield as it is, before the herder took the last space, so it counted the hatchling
describe('Bot scoring a herder', function () {
    const setup = (units) =>
        function () {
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
                    // a battlefield of 5
                    phoenixborn: 'saria-guideman',
                    inPlay: Array(units).fill('iron-worker'),
                    hand: ['raptor-herder', 'ptera-herder'],
                    archives: ['raptor-hatchling', 'ptera-hatchling'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'divine', 'divine']
                }
            });
            this.bot = this.player2.player;
            this.bot.profile = getProfile('default');
            this.score = (card) =>
                new BotActionScorer(this.bot).score(
                    this.bot.getAllActions().find((a) => a.card === card)
                );
            // the score with no hatching in archives to summon
            this.withoutHatchling = (card, hatchling) => {
                this.player2.moveCard(hatchling, 'purged');
                const score = this.score(card);
                this.player2.moveCard(hatchling, 'archives');
                return score;
            };
        };

    describe('with room for one unit', function () {
        beforeEach(setup(4));

        it('counts no hatchling', function () {
            expect(this.score(this.raptorHerder)).toBeCloseTo(
                this.withoutHatchling(this.raptorHerder, this.raptorHatchling),
                5
            );
            expect(this.score(this.pteraHerder)).toBeCloseTo(
                this.withoutHatchling(this.pteraHerder, this.pteraHatchling),
                5
            );
        });
    });

    describe('with room for two', function () {
        beforeEach(setup(3));

        it('counts the hatchling', function () {
            expect(this.score(this.raptorHerder)).toBeGreaterThan(
                this.withoutHatchling(this.raptorHerder, this.raptorHatchling)
            );
            expect(this.score(this.pteraHerder)).toBeGreaterThan(
                this.withoutHatchling(this.pteraHerder, this.pteraHatchling)
            );
        });
    });
});
