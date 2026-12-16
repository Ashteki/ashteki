const BotDiceLowering = require('../../../server/game/solo/BotDiceLowering');
const { chanceInHand } = require('../../../server/game/solo/BotReactionThreat');
const { ReactionHarm } = BotDiceLowering;

describe('Bot dice lowering', function () {
    const setup = (botProfile, options = {}) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    // a natural power die pays for Ice Trap
                    hand: ['ice-trap', 'ice-trap'],
                    dicepool: options.opponentDice || ['natural', 'charm', 'ceremonial']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: [],
                    hand: options.botHand || [],
                    dicepool: options.botDice || ['illusion', 'illusion', 'divine']
                }
            });
            this.game.gameFormat = 'precon';
            this.bot = this.player2.player;
            this.opponent = this.player1.player;
            this.opponentDie = (magic) => this.opponent.dice.find((d) => d.magic === magic);
        };

    describe('planning', function () {
        beforeEach(setup('illusion'));

        it('lowers the die that pays for a reaction spell the opponent holds', function () {
            const plan = new BotDiceLowering(this.bot).plan(this.opponent.dice, 2);
            expect(plan.dice).toEqual([this.opponentDie('natural')]);
            // the bot cannot see the hand: 2 copies among the unseen cards, a hand of 2
            const unseen = this.opponent.hand.length + this.opponent.deck.length;
            expect(plan.value).toBeCloseTo(ReactionHarm * chanceInHand(unseen, 2, 2), 5);
        });

        it('lowers two dice when the opponent has two that could pay', function () {
            this.opponentDie('charm').magic = 'natural';
            const plan = new BotDiceLowering(this.bot).plan(this.opponent.dice, 2);
            expect(plan.dice.length).toBe(2);
            expect(plan.dice.every((d) => d.magic === 'natural')).toBe(true);

            // one die is not enough to switch it off
            expect(new BotDiceLowering(this.bot).plan(this.opponent.dice, 1).value).toBe(0);
        });

        it('finds nothing to switch off when no reaction is known', function () {
            this.game.gameFormat = 'constructed';
            const plan = new BotDiceLowering(this.bot).plan(this.opponent.dice, 2);
            expect(plan.dice).toEqual([]);
            expect(plan.value).toBe(0);
        });

        it('fills the rest of the choice with power dice', function () {
            const chosen = new BotDiceLowering(this.bot).choose(this.opponent.dice, 2);
            expect(chosen.length).toBe(2);
            expect(chosen[0]).toBe(this.opponentDie('natural'));
        });
    });

    describe('with illusionPower', function () {
        beforeEach(setup('illusion'));

        it("uses the illusion power to lower the die that pays for the opponent's reaction", function () {
            this.player1.endTurn();
            expect(this.opponentDie('natural').level).toBe('class');
            // the second die it may lower is another power die
            expect(this.opponent.dice.filter((d) => d.level === 'class').length).toBe(2);
            expect(this.bot.dice.filter((d) => d.magic === 'illusion' && d.exhausted).length).toBe(
                1
            );
        });
    });

    describe('with illusionPower and nothing to switch off', function () {
        beforeEach(setup('illusion', { opponentDice: ['charm', 'ceremonial'] }));

        it('does not use the illusion power', function () {
            this.player1.endTurn();
            expect(this.opponent.dice.every((d) => d.level === 'power')).toBe(true);
            expect(this.bot.dice.some((d) => d.exhausted)).toBe(false);
        });
    });

    describe('with illusionPower and its only illusion die needed for a reaction spell', function () {
        beforeEach(setup('illusion', { botHand: ['vanish'], botDice: ['illusion', 'divine'] }));

        it('keeps the die', function () {
            this.player1.endTurn();
            expect(this.opponentDie('natural').level).toBe('power');
            expect(this.bot.dice.some((d) => d.exhausted)).toBe(false);
        });
    });

    describe('without illusionPower', function () {
        beforeEach(setup('default'));

        it('does not use the illusion power', function () {
            this.player1.endTurn();
            expect(this.opponentDie('natural').level).toBe('power');
            expect(this.bot.dice.some((d) => d.exhausted)).toBe(false);
        });
    });
});
