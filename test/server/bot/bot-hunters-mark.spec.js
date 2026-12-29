const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const { damageDealt, fight } = require('../../../server/game/solo/BotCombat');

describe("Bot and Hunter's Mark", function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'rimea-careworn',
                inPlay: ['false-demon'],
                dicepool: ['illusion'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                botProfile: 'default',
                phoenixborn: 'harold-westraven',
                inPlay: ['cerulean-diver'],
                spellboard: [],
                hand: ['molten-gold'],
                dicepool: ['natural', 'natural'],
                archives: ['hunters-mark']
            }
        });
        this.bot = this.player2.player;
        this.mark = () => {
            const mark = this.huntersMark;
            this.bot.removeCardFromPile(mark);
            mark.moveTo('play area');
            this.falseDemon.upgrades.push(mark);
            mark.parent = this.falseDemon;
            this.game.checkGameState(true);
            expect(this.falseDemon.sumEffects('multiplyDamage')).toBe(2);
        };
        this.attackOnDemon = () => {
            this.falseDemon.exhaust();
            return new BotAttackPlanner(this.bot)
                .unitAttacks([this.ceruleanDiver])
                .find((o) => o.target === this.falseDemon);
        };
    });

    it('counts the damage a marked unit takes twice in a fight', function () {
        // cerulean diver (1/1) into false demon (2/2)
        expect(damageDealt(this.ceruleanDiver, this.falseDemon)).toBe(1);
        expect(fight(this.ceruleanDiver, this.falseDemon).defenderDies).toBe(false);
        this.mark();
        expect(damageDealt(this.ceruleanDiver, this.falseDemon)).toBe(2);
        expect(fight(this.ceruleanDiver, this.falseDemon).defenderDies).toBe(true);
        // not the damage it deals
        expect(damageDealt(this.falseDemon, this.ceruleanDiver)).toBe(2);
    });

    it('doubles what armor leaves', function () {
        const marked = { attack: 0, life: 4, damage: 0, armor: 1, damageMultiplier: 2 };
        expect(damageDealt({ attack: 3 }, marked)).toBe(4);
        expect(damageDealt({ attack: 1 }, marked)).toBe(0);
    });

    it('plans the attack that kills a marked unit', function () {
        expect(this.attackOnDemon().score).toBeLessThanOrEqual(0);
        this.mark();
        const attack = this.attackOnDemon();
        expect(attack.score).toBeGreaterThan(0);
        expect(attack.kills).toEqual([this.falseDemon]);
    });

    it('sees that 1 damage destroys a marked unit with 2 life', function () {
        const policy = new BotChoicePolicy(this.bot);
        expect(policy.destroys(1, this.falseDemon)).toBe(false);
        this.mark();
        expect(policy.destroys(1, this.falseDemon)).toBe(true);
    });

    it('is still harmful to its unit', function () {
        expect(new BotChoicePolicy(this.bot).classifyAlteration(this.huntersMark)).toBe('harm');
        const action = this.bot.getAllActions().find((a) => a.card === this.haroldWestraven);
        expect(new BotActionScorer(this.bot).score(action)).toBeGreaterThan(0);
    });
});

describe("Bot action scorer with Hunter's Mark", function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'maeoni-viper',
                inPlay: ['hammer-knight', 'iron-worker'],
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
                dicepool: ['divine'],
                archives: ['hunters-mark']
            }
        });
        this.bot = this.player2.player;
        this.score = () =>
            new BotActionScorer(this.bot).score(
                this.bot.getAllActions().find((a) => a.card === this.forkLightning)
            );
    });

    it('counts the damage to a marked unit twice', function () {
        const before = this.score();
        const mark = this.huntersMark;
        this.bot.removeCardFromPile(mark);
        mark.moveTo('play area');
        this.hammerKnight.upgrades.push(mark);
        mark.parent = this.hammerKnight;
        this.game.checkGameState(true);
        // hammer knight loses 2 life, not 1
        expect(this.score()).toBeCloseTo(before + 1, 5);
    });
});
