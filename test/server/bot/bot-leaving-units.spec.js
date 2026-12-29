const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const { leavesAtRoundEnd } = require('../../../server/game/solo/BotLeavingUnits');
const { getProfile } = require('../../../server/game/solo/BotProfile');

// nosuchmethod's report: the bot attacked exhausted Shade Prowlers (2/3, Fade: destroyed at the
// end of the round)
describe('Bot and units that leave play this round (leavingUnits)', function () {
    beforeEach(function () {
        this.start = ({ profile = 'default', inPlay = ['shade-prowler'], hand = [] } = {}) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'harold-westraven',
                    inPlay,
                    dicepool: ['illusion'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: profile,
                    phoenixborn: 'rimea-careworn',
                    inPlay: ['hammer-knight'],
                    spellboard: [],
                    hand,
                    dicepool: ['natural', 'natural']
                }
            });
            this.bot = this.player2.player;
        };
        this.attackOn = (target) =>
            new BotAttackPlanner(this.bot)
                .unitAttacks([this.hammerKnight])
                .find((o) => o.target === target).score;
        this.scoreOf = (card) =>
            new BotActionScorer(this.bot).score(
                this.bot.getAllActions().find((a) => a.card === card)
            );
    });

    it('knows which units leave play at the end of the round', function () {
        this.start({ inPlay: ['shade-prowler', 'panther-spirit', 'prism-tetra', 'iron-worker'] });
        expect(leavesAtRoundEnd(this.shadeProwler)).toBe(true);
        expect(leavesAtRoundEnd(this.pantherSpirit)).toBe(true);
        expect(leavesAtRoundEnd(this.ironWorker)).toBe(false);
        // Scatter: unless it has a status token
        expect(leavesAtRoundEnd(this.prismTetra)).toBe(true);
        this.prismTetra.addToken('status', 1);
        expect(leavesAtRoundEnd(this.prismTetra)).toBe(false);
    });

    it('counts a unit with Fade Away on it as leaving', function () {
        this.start({ inPlay: ['iron-worker'], hand: ['fade-away'] });
        this.bot.removeCardFromPile(this.fadeAway);
        this.fadeAway.moveTo('play area');
        this.ironWorker.upgrades.push(this.fadeAway);
        this.fadeAway.parent = this.ironWorker;
        expect(leavesAtRoundEnd(this.ironWorker)).toBe(true);
    });

    it('does not count a unit whose round end ability does something else', function () {
        this.start({ inPlay: ['crypt-guardian', 'ruin-dweller', 'blood-puppet'] });
        expect(leavesAtRoundEnd(this.cryptGuardian)).toBe(false);
        expect(leavesAtRoundEnd(this.ruinDweller)).toBe(false);
        expect(leavesAtRoundEnd(this.bloodPuppet)).toBe(false);
    });

    it('sees nothing to gain from attacking an exhausted one', function () {
        this.start();
        expect(this.attackOn(this.shadeProwler)).toBeGreaterThan(0);
        this.shadeProwler.exhaust();
        expect(this.attackOn(this.shadeProwler)).toBeLessThanOrEqual(0);
        this.bot.profile = getProfile('leavingFull');
        expect(this.attackOn(this.shadeProwler)).toBeGreaterThan(0);
    });

    it('attacks something else in its turn', function () {
        this.start({ inPlay: ['shade-prowler', 'iron-worker'] });
        this.shadeProwler.exhaust();
        this.ironWorker.exhaust();
        this.player1.endTurn();
        expect(this.game.attackState).toBeDefined();
        expect(this.game.attackState.target).not.toBe(this.shadeProwler);
    });

    it('prefers any other target, but may take it when it must', function () {
        this.start({ inPlay: ['shade-prowler', 'anchornaut'], hand: ['molten-gold'] });
        this.shadeProwler.exhaust();
        const policy = new BotChoicePolicy(this.bot);
        const action = { name: 'damage', amount: 3 };
        const ranked = policy.rankTargets([action], [this.shadeProwler, this.anchornaut]);
        expect(ranked.map((r) => r.card)).toEqual([this.anchornaut, this.shadeProwler]);
        expect(ranked[1].score).toBeGreaterThan(0);
    });

    it('does not spend removal on an exhausted one', function () {
        this.start({ hand: ['molten-gold'] });
        const ready = this.scoreOf(this.moltenGold);
        this.shadeProwler.exhaust();
        expect(ready).toBeGreaterThan(0);
        expect(this.scoreOf(this.moltenGold)).toBeLessThan(0);
    });
});
