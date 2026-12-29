const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
const BotChoicePolicy = require('../../../server/game/solo/BotChoicePolicy');
const { getProfile } = require('../../../server/game/solo/BotProfile');

// From Schmendrix's game (December 2026): the bot used Hope Everthorn's Duplicate on its only
// Scrawler, whose Tag 1 then had to exhaust a Scrawler, and the copy was destroyed at the end of the
// turn. With turnCopies (on in default; experiment copiesFlat turns it off) a copy is worth only
// what it does this turn
describe('Bot using a copy that lasts the turn (Duplicate)', function () {
    beforeEach(function () {
        this.start = (
            inPlay,
            opposing = [],
            { archives = inPlay, botProfile = 'default', phoenixborn = 'aradel-summergaard' } = {}
        ) => {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn,
                    inPlay: opposing,
                    dicepool: ['natural', 'natural'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'hope-everthorn',
                    inPlay,
                    hand: [],
                    spellboard: [],
                    archives,
                    // no natural die, so no dice power
                    dicepool: ['time', 'time']
                }
            });
            this.bot = this.player2.player;
        };
        this.score = (profile = 'default') => {
            this.bot.profile = getProfile(profile);
            this.scorer = new BotActionScorer(this.bot);
            const action = this.bot.getAllActions().find((a) => a.card === this.hopeEverthorn);
            return this.scorer.score(action);
        };
    });

    it('is not used on a Scrawler that can only exhaust a Scrawler', function () {
        this.start(['scrawler'], ['hammer-knight']);
        expect(this.score('copiesFlat')).toBeGreaterThan(0);
        expect(this.score()).toBeLessThan(0);
        this.player1.endTurn();
        expect(this.hopeEverthorn.exhausted).toBe(false);
    });

    it('is worth more with an opposing unit for the copied Scrawler to exhaust', function () {
        this.start(['scrawler'], ['hammer-knight', 'fire-archer']);
        const withTarget = this.score();
        this.player1.moveCard(this.fireArcher, 'discard');
        expect(withTarget).toBeGreaterThan(this.score());
    });

    it('is worth nothing with no copy left to bring into play', function () {
        this.start(['mist-spirit'], [], { archives: [] });
        expect(this.score()).toBeLessThan(0);
    });

    it('is worth nothing once the main action is spent, when only an attack is to gain', function () {
        this.start(['mist-spirit']);
        expect(this.score()).toBeGreaterThan(0);
        expect(this.scorer.lastTurnBoost).toBe(true);
        this.bot.actions.main = false;
        expect(this.score()).toBeLessThan(0);
    });

    it('is worth making for what the destroyed copy leaves (Salamander Monk)', function () {
        this.start(['salamander-monk'], [], {
            archives: ['salamander-monk', 'salamander-monk-spirit']
        });
        this.bot.actions.main = false;
        expect(this.score()).toBeGreaterThan(0);
        expect(this.scorer.lastTurnBoost).toBe(false);
    });

    it('counts nothing for abilities that only act on the copy (Wishing Wing)', function () {
        this.start(['wishing-wing']);
        this.bot.actions.main = false;
        // a time power die, so the copy would get its token
        expect(this.bot.dice.some((d) => d.magic === 'time' && d.level === 'power')).toBe(true);
        expect(this.score('copiesFlat')).toBeGreaterThan(0);
        expect(this.score()).toBeLessThan(0);
    });

    it('counts what the copy does to the opponent when destroyed (Whisperer)', function () {
        this.start(['whisperer']);
        this.bot.actions.main = false;
        expect(this.score()).toBeGreaterThan(0);
    });

    it('copies a unit just before attacking with both', function () {
        this.start(['sleeping-widow']);
        this.player1.endTurn();
        expect(this.hopeEverthorn.exhausted).toBe(true);
        expect(this.aradelSummergaard.damage).toBe(4);
        expect(this.bot.unitsInPlay.length).toBe(1);
    });

    it('copies the unit whose copy adds most to the attack', function () {
        this.start(['mist-spirit', 'sleeping-widow']);
        this.player1.endTurn();
        // Mist Spirit 1, Sleeping Widow 2 and its copy 2
        expect(this.aradelSummergaard.damage).toBe(5);
    });

    it('harms its own copy before its other units, but not less an opposing one', function () {
        this.start(['sleeping-widow', 'mist-spirit'], ['fire-archer']);
        this.sleepingWidow.tokens.duplicate = 1;
        this.fireArcher.tokens.duplicate = 1;
        const policy = new BotChoicePolicy(this.bot);
        const cards = [this.mistSpirit, this.sleepingWidow, this.fireArcher];
        const ranked = policy.rankTargets([this.game.actions.exhaust()], cards);
        expect(ranked.map((r) => r.card)).toEqual([
            this.fireArcher,
            this.sleepingWidow,
            this.mistSpirit
        ]);
        expect(ranked[0].score).toBeGreaterThan(0);
        expect(ranked[1].score).toBeLessThan(0);
    });

    it('does not count a copy as a blocker, or as a loss in an attack', function () {
        this.start(['sleeping-widow', 'mist-spirit'], ['hammer-knight']);
        const copy = this.mistSpirit;
        this.hopeEverthorn.tokens.damage = this.hopeEverthorn.life - 3;
        const planner = BotAttackPlanner.forProfile(this.bot);
        const attack = { attackers: [this.sleepingWidow], kills: [] };
        expect(planner.exposesLethal(attack)).toBe(false);
        expect(planner.value(copy)).toBeGreaterThan(0);
        copy.tokens.duplicate = 1;
        expect(planner.exposesLethal(attack)).toBe(true);
        expect(planner.value(copy)).toBe(0);
        expect(planner.attackerCost(copy, this.hammerKnight)).toBe(0);
    });
});
