const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { getProfile } = require('../../../server/game/solo/BotProfile');

describe('Bot discard costs', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                dicepool: ['natural', 'natural']
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'ethias-hollowbrook',
                spellboard: ['summon-black-coil'],
                archives: ['black-coil', 'black-coil'],
                hand: ['molten-gold'],
                dicepool: ['astral', 'astral']
            }
        });
        this.bot = this.player2.player;
        this.summon = this.bot
            .getAllActions()
            .find((a) => a.card === this.summonBlackCoil && a.title === 'Summon Black Coil');
    });

    it('counts the card a summon discards from hand as a card played', function () {
        expect(this.summon).toBeDefined();
        const withCost = new BotActionScorer(this.bot).score(this.summon);
        this.bot.profile = getProfile('discardFree');
        const free = new BotActionScorer(this.bot).score(this.summon);
        expect(free - withCost).toBeCloseTo(0.25, 5);
    });
});
