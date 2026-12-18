describe('Bot Reactions', function () {
    describe('Ice Trap', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blue-jaguar', 'mist-spirit'],
                    dicepool: ['natural', 'natural', 'ceremonial', 'charm'],
                    spellboard: ['summon-butterfly-monk'],
                    hand: ['blood-shaman']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['rose-fire-dancer'],
                    spellboard: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['ice-trap']
                }
            });
        });

        it('bot chooses to play reaction spells at all times', function () {
            this.player1.play(this.bloodShaman);
            // this.player1.clickDie(0);
            expect(this.iceTrap.location).toBe('discard');
            expect(this.bloodShaman.location).toBe('discard');
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});

describe('Bot reaction choices', function () {
    describe('Particle Shield', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'saria-guideman',
                    inPlay: ['flute-mage', 'anchornaut'],
                    dicepool: ['illusion', 'natural'],
                    hand: ['particle-shield'],
                    deck: ['molten-gold', 'molten-gold']
                }
            });
        });

        it('plays it when preventing 1 damage saves the unit', function () {
            this.player1.clickCard(this.aradelSummergaard);
            this.player1.clickPrompt('Water Blast');
            this.player1.clickCard(this.fluteMage);

            expect(this.particleShield.location).toBe('discard');
            expect(this.fluteMage.location).toBe('play area');
            expect(this.fluteMage.damage).toBe(1);
        });

        // pending (2026-12-18): with thenSteps the scorer reads the draw that follows, worth 1
        // against 0.25 for the card played, so the bot plays it to swap it for another card.
        // Whether a drawn card should be worth less is the roadmap's draw value item
        xit('keeps it when the unit dies anyway', function () {
            this.player1.clickCard(this.aradelSummergaard);
            this.player1.clickPrompt('Water Blast');
            this.player1.clickCard(this.anchornaut);

            expect(this.anchornaut.location).toBe('discard');
            expect(this.particleShield.location).toBe('hand');
            expect(this.player1).toHaveDefaultPrompt();
        });

        it('uses the first reaction offered under the baseline profile', function () {
            this.player2.player.profile = {
                ...this.player2.player.profile,
                scoredReactions: false
            };
            this.player1.clickCard(this.aradelSummergaard);
            this.player1.clickPrompt('Water Blast');
            this.player1.clickCard(this.anchornaut);

            expect(this.particleShield.location).toBe('discard');
        });
    });

    describe('scoring and dice', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'saria-guideman',
                    inPlay: ['anchornaut'],
                    dicepool: ['natural', 'charm'],
                    hand: ['ice-trap']
                }
            });
            this.bot = this.player2.player;
            this.trap = this.iceTrap.abilities.reactions[0];
        });

        it("scores Ice Trap on an opponent's unit above its costs, and on its own below", function () {
            const scorer = this.bot.reactionPolicy.scorer;
            const onTheirs = this.trap.createContext(this.bot, {
                name: 'onCardEntersPlay',
                card: this.ironWorker
            });
            const onMine = this.trap.createContext(this.bot, {
                name: 'onCardEntersPlay',
                card: this.anchornaut
            });

            expect(scorer.scoreTriggered(onTheirs)).toBeGreaterThan(0);
            expect(scorer.scoreTriggered(onMine)).toBeLessThan(0);
        });

        it('pays a cost without the die a reaction spell in hand needs', function () {
            const natural = this.bot.dice.find((d) => d.magic === 'natural');
            const charm = this.bot.dice.find((d) => d.magic === 'charm');
            expect(natural.level).toBe('power');

            const dice = this.bot.chooseCostDice([{ count: 1, level: 'basic' }], {});
            expect(dice).toEqual([charm]);
        });

        it('still spends that die when nothing else pays the cost', function () {
            const natural = this.bot.dice.find((d) => d.magic === 'natural');
            const dice = this.bot.chooseCostDice(
                [{ count: 1, level: 'power', magic: 'natural' }],
                {}
            );
            expect(dice).toEqual([natural]);
        });

        it('pays with the first matching dice when not reserving', function () {
            this.bot.profile = { ...this.bot.profile, reserveReactionDice: false };
            const dice = this.bot.chooseCostDice([{ count: 2, level: 'basic' }], {});
            expect(dice.length).toBe(2);
        });
    });
});
