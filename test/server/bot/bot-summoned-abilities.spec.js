const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');

// Schmendrix's report (December 2026): Hope's first unit was a Scrawler. Its Tag 1 exhausts a unit
// with less attack than there are Scrawlers in play, so the first does nothing to a unit with any
// attack, but a conjuration's enters-play ability counted a flat point, which put it level with
// Salamander Monk. With summonedAbilities (on in default; experiment summonedFlat turns it off)
// it is read.
describe('Bot scoring of a summoned unit with an enters-play ability', function () {
    const setup = (opposing, inPlay) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: opposing,
                    dicepool: ['natural', 'natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'hope-everthorn',
                    inPlay,
                    hand: [],
                    spellboard: ['summon-scrawler', 'summon-salamander-monk'],
                    dicepool: ['time', 'time', 'sympathy', 'sympathy'],
                    archives: ['scrawler', 'scrawler', 'salamander-monk', 'salamander-monk-spirit']
                }
            });
            this.bot = this.player2.player;
            this.score = (book, profile = 'default') => {
                this.bot.profile = getProfile(profile);
                const action = this.bot.getAllActions().find((a) => a.card === book);
                return new BotActionScorer(this.bot).score(action);
            };
        };

    describe('with nothing for the first Scrawler to exhaust', function () {
        beforeEach(setup(['realm-walker'], []));

        it('adds nothing for Tag 1', function () {
            expect(this.score(this.summonScrawler)).toBeCloseTo(
                this.score(this.summonScrawler, 'summonedFlat') - 1,
                5
            );
        });

        it('summons Salamander Monk first', function () {
            this.player1.endTurn();
            expect(this.summonSalamanderMonk.exhausted).toBe(true);
            expect(this.summonScrawler.exhausted).toBe(false);
        });

        it('leaves the player as it was', function () {
            this.score(this.summonScrawler);
            expect(Object.keys(this.bot)).not.toContain('countUnits');
        });
    });

    describe('with a Scrawler in play and an opposing unit with 1 attack', function () {
        beforeEach(setup(['fire-archer'], ['scrawler']));

        it('counts the second Scrawler, so that it can exhaust the unit', function () {
            const canExhaust = this.score(this.summonScrawler);
            this.player1.moveCard(this.fireArcher, 'discard');
            expect(canExhaust).toBeGreaterThan(this.score(this.summonScrawler));
        });
    });
});
