const BotAttackPlanner = require('../../../server/game/solo/BotAttackPlanner');
const BotDeathTriggers = require('../../../server/game/solo/BotDeathTriggers');
const { getProfile } = require('../../../server/game/solo/BotProfile');
const { BoardModel, evaluate } = require('../../../server/game/solo/BotEvaluation');

describe('Bot death triggers (jessaBurn)', function () {
    const setup = (botProfile, bot = {}) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: Object.assign(
                    {
                        dummy: true,
                        bot: true,
                        botProfile,
                        phoenixborn: 'jessa-na-ni',
                        inPlay: ['fire-archer'],
                        spellboard: ['chant-of-revenge'],
                        hand: ['final-cry'],
                        archives: ['sleeping-widow', 'sleeping-widow'],
                        dicepool: ['ceremonial', 'ceremonial', 'divine', 'divine']
                    },
                    bot
                )
            });
            this.bot = this.player2.player;
        };

    describe('finding them', function () {
        beforeEach(setup('jessaBurn'));

        it("lists Jessa's ability, Final Cry and Chant of Revenge", function () {
            const triggers = BotDeathTriggers.forPlayer(this.bot);
            expect(triggers.uses.map((u) => u.stub).sort()).toEqual([
                'chant-of-revenge',
                'final-cry',
                'jessa-na-ni'
            ]);
        });

        it("fires them all for the death of the bot's ally", function () {
            const result = BotDeathTriggers.forPlayer(this.bot).resolve({
                own: [this.fireArcher]
            });
            expect(result.pbDamage).toBe(3);
            expect(result.delayedDamage).toBe(1);
            // Jessa's basic and Final Cry's ceremonial power
            expect(result.dice).toBe(2);
            expect(result.cards).toBe(1);
        });

        it("fires only Jessa's ability for an opposing unit's death", function () {
            const result = BotDeathTriggers.forPlayer(this.bot).resolve({
                opponent: [this.ironWorker]
            });
            expect(result.pbDamage).toBe(1);
            expect(result.delayedDamage).toBe(0);
        });

        it('leaves out a Chant of Revenge that holds its token already', function () {
            this.chantOfRevenge.addToken('status');
            const triggers = BotDeathTriggers.forPlayer(this.bot);
            expect(triggers.uses.map((u) => u.stub)).not.toContain('chant-of-revenge');
        });

        it('leaves out a reaction spell its dice cannot pay for', function () {
            this.bot.dice.forEach((d) => (d.level = 'basic'));
            const triggers = BotDeathTriggers.forPlayer(this.bot);
            const result = triggers.resolve({ own: [this.fireArcher] });
            expect(result.pbDamage).toBe(1);
        });

        it('values the deaths in the board evaluation', function () {
            const model = BoardModel.fromPlayer(this.bot);
            const before = evaluate(model);
            const after = model.clone();
            after.me.units[0].damage = 1;
            this.bot.profile = getProfile('default');
            const flat = BoardModel.fromPlayer(this.bot);
            const flatAfter = flat.clone();
            flatAfter.me.units[0].damage = 1;
            // losing Fire Archer costs default its value; jessaBurn gains from the burn
            expect(evaluate(flatAfter) - evaluate(flat)).toBeLessThan(0);
            expect(evaluate(after) - before).toBeGreaterThan(0);
        });
    });

    describe('with only one reaction spell play left this round', function () {
        beforeEach(
            setup('jessaBurn', {
                hand: ['final-cry', 'summon-sleeping-widows'],
                dicepool: ['ceremonial', 'ceremonial', 'ceremonial', 'divine']
            })
        );

        it('plays one of Final Cry and Summon Sleeping Widows, whatever the deaths', function () {
            this.bot.dice.forEach((d) => (d.level = 'power'));
            const result = BotDeathTriggers.forPlayer(this.bot).resolve({
                own: [this.fireArcher, this.fireArcher]
            });
            expect(result.cards).toBe(1);
        });
    });

    describe('with the default profile', function () {
        beforeEach(setup('default'));

        it('counts none', function () {
            expect(BotDeathTriggers.forPlayer(this.bot)).toBeNull();
        });

        it('does not block Iron Worker with Fire Archer', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.jessaNaNi);
            this.player1.clickCard(this.ironWorker);
            this.player1.clickPrompt('Done');
            expect(this.fireArcher.location).toBe('play area');
            expect(this.jessaNaNi.damage).toBe(2);
        });

        it('scores an attack that loses Fire Archer below nothing', function () {
            const planner = new BotAttackPlanner(this.bot, { pbDamageByLife: true });
            expect(planner.scoreUnitAttack(this.fireArcher, this.ironWorker)).toBeLessThan(0);
        });

        it('counts no burn for a unit an attack kills', function () {
            const planner = new BotAttackPlanner(this.bot, { pbDamageByLife: true });
            expect(planner.deathValue([this.ironWorker])).toBe(0);
        });
    });

    describe('with jessaBurn', function () {
        beforeEach(setup('jessaBurn'));

        it('chump blocks Iron Worker with Fire Archer, and burns with its death', function () {
            this.player1.clickPrompt('Attack');
            this.player1.clickCard(this.jessaNaNi);
            this.player1.clickCard(this.ironWorker);
            this.player1.clickPrompt('Done');
            expect(this.fireArcher.location).toBe('discard');
            expect(this.jessaNaNi.damage).toBe(0);
            // Jessa's ability and Final Cry
            expect(this.aradelSummergaard.damage).toBe(3);
            expect(this.chantOfRevenge.status).toBe(1);
        });

        it('does not count the burn when its own attacker would die', function () {
            const planner = new BotAttackPlanner(this.bot, { pbDamageByLife: true });
            expect(planner.scoreUnitAttack(this.fireArcher, this.ironWorker)).toBeLessThan(0);
        });

        it("counts Jessa's burn for a unit an attack kills", function () {
            const planner = new BotAttackPlanner(this.bot, { pbDamageByLife: true });
            expect(planner.deathValue([this.ironWorker])).toBeGreaterThan(0);
        });
    });
});
