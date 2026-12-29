const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const { Weights } = require('../../../server/game/solo/BotEvaluation');

// Fork Lightning: its first target has no game action, and the second deals 1 damage to both
describe('Bot paired targets', function () {
    beforeEach(function () {
        this.start = (inPlay) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'maeoni-viper',
                    inPlay,
                    dicepool: ['natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'dimona-odinstar',
                    inPlay: [],
                    spellboard: [],
                    hand: ['fork-lightning'],
                    dicepool: ['divine']
                }
            });
            this.bot = this.player2.player;
        };
        this.score = () => {
            const scorer = new BotActionScorer(this.bot);
            const action = this.bot.getAllActions().find((a) => a.card === this.forkLightning);
            return { value: scorer.score(action), targets: scorer.lastTargets };
        };
        // the die and the card
        this.cost = Weights.readyDie + 0.25;
    });

    it('damages two units, those it destroys first', function () {
        // hammer knight 3/4, anchornaut 0/1, iron worker 2/2
        this.start(['hammer-knight', 'anchornaut', 'iron-worker']);
        this.player1.endTurn();
        expect(this.forkLightning.location).toBe('discard');
        expect(this.anchornaut.location).toBe('discard');
        // the round has ended, so the knight's wound is in the log only
        expect(this.getChatLogs(20)).toContain('Hammer Knight receives 1 damage');
    });

    it('is scored by the damage to both', function () {
        this.start(['hammer-knight', 'anchornaut']);
        const { value, targets } = this.score();
        // anchornaut destroyed (1) and 1 life of hammer knight's
        expect(value).toBeCloseTo(1 + 1 - this.cost, 5);
        expect(targets).toEqual([this.anchornaut, this.hammerKnight]);
    });

    it('is not played with only one unit to target', function () {
        this.start(['hammer-knight']);
        expect(this.score().value).toBeLessThan(0);
        this.player1.endTurn();
        expect(this.forkLightning.location).toBe('hand');
    });
});
