const BotActionScorer = require('../../../server/game/solo/BotActionScorer');

describe('Bot conjured alterations', function () {
    beforeEach(function () {
        this.start = (bot) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'victoria-glassfire',
                    inPlay: ['hammer-knight'],
                    dicepool: ['ceremonial']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'rin-northfell',
                    inPlay: ['ember-heart', 'iron-worker'],
                    dicepool: ['natural', 'natural'],
                    archives: [],
                    ...bot
                }
            });
            this.bot = this.player2.player;
        };
        this.scoreOf = (card) => {
            const action = this.bot.getAllActions().find((a) => a.card === card);
            expect(action).toBeDefined();
            return new BotActionScorer(this.bot).score(action);
        };
    });

    it('uses Ice Buff while one is left', function () {
        this.start({ archives: ['ice-buff'] });
        expect(this.scoreOf(this.rinNorthfell)).toBeGreaterThan(0);
        this.player1.endTurn();
        expect(this.rinNorthfell.exhausted).toBe(true);
        expect(this.iceBuff.location).toBe('play area');
    });

    it('does not use Ice Buff with none left', function () {
        this.start({});
        expect(this.scoreOf(this.rinNorthfell)).toBe(0);
        this.player1.endTurn();
        expect(this.rinNorthfell.exhausted).toBe(false);
    });

    it('does not mark prey with no Hunters Mark left', function () {
        this.start({ phoenixborn: 'harold-westraven' });
        expect(this.scoreOf(this.haroldWestraven)).toBe(0);
    });

    it('does not play Clashing Tempers with no adaptations left', function () {
        this.start({ hand: ['clashing-tempers'] });
        expect(this.scoreOf(this.clashingTempers)).toBeLessThan(0);
    });

    it('still counts Clashing Tempers with one adaptation left', function () {
        this.start({ hand: ['clashing-tempers'], archives: ['fire-adaptation'] });
        expect(this.scoreOf(this.clashingTempers)).toBeGreaterThan(0);
    });
});
