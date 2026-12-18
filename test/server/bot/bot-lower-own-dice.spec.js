const { Level } = require('../../../server/constants');

describe('Bot lowering its own dice (lowerOwnDice)', function () {
    const setup = (botProfile, attacker) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [attacker],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    phoenixborn: 'echo-greystorm',
                    inPlay: [],
                    hand: ['absorption'],
                    deck: ['iron-worker', 'iron-worker'],
                    dicepool: ['sympathy', 'sympathy', 'natural', 'natural']
                }
            });
            this.bot = this.player2.player;
            // two sympathy power dice (one pays Absorption), a natural class die and a basic one
            const [s1, s2, n1, n2] = this.bot.dice;
            s1.level = Level.Power;
            s2.level = Level.Power;
            n1.level = Level.Class;
            n2.level = Level.Basic;
            this.attackPhoenixborn = (unit) => {
                this.player1.clickAttack(this.echoGreystorm);
                this.player1.clickCard(unit);
                this.player1.clickDone();
            };
        };

    describe('against 3 damage', function () {
        beforeEach(setup('lowerOwnDice', 'hammer-knight'));

        it('plays Absorption, lowering the class die before the power die', function () {
            this.attackPhoenixborn(this.hammerKnight);
            expect(this.absorption.location).toBe('discard');
            // the cost spent a sympathy power die; the other two non-basic dice were lowered
            expect(this.echoGreystorm.damage).toBe(1);
            const ready = this.bot.dice.filter((d) => !d.exhausted);
            expect(ready.filter((d) => d.level === Level.Power).length).toBe(0);
            expect(this.bot.dice.filter((d) => d.level === Level.Basic).length).toBe(2);
        });
    });

    describe('against 1 damage', function () {
        beforeEach(setup('lowerOwnDice', 'mist-spirit'));

        it('lowers only one die, the class die', function () {
            this.attackPhoenixborn(this.mistSpirit);
            expect(this.absorption.location).toBe('discard');
            expect(this.echoGreystorm.damage).toBe(0);
            const sympathy = this.bot.dice.filter((d) => d.magic === 'sympathy');
            // one paid the cost (exhausted), the other kept its power side
            expect(sympathy.filter((d) => d.level === Level.Power).length).toBe(2);
            expect(this.bot.dice.filter((d) => d.level === Level.Basic).length).toBe(2);
        });
    });

    describe('with the default profile', function () {
        beforeEach(setup('default', 'hammer-knight'));

        // it cannot read Absorption (an unknown score, which may still be played), and its dice
        // prompt picks basic dice, which cannot go lower: nothing is prevented
        it('prevents no damage', function () {
            this.attackPhoenixborn(this.hammerKnight);
            expect(this.echoGreystorm.damage).toBe(3);
        });
    });
    describe('with Star Prison on one of its units (any profile)', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'tash-cantasita',
                    inPlay: ['flute-mage'],
                    dicepool: ['artifice', 'charm', 'astral'],
                    hand: ['star-prison'],
                    deck: ['hollow', 'tripwire', 'fate-reflection']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'coal-roarkwin',
                    inPlay: ['iron-worker'],
                    hand: [],
                    dicepool: ['natural', 'natural']
                }
            });
            this.bot = this.player2.player;
        });

        it('lowers a class die at the start of its turn, as it must, and the unit stays imprisoned', function () {
            this.bot.dice[0].level = Level.Class;
            this.player1.play(this.starPrison);
            this.player1.clickCard(this.ironWorker);
            expect(this.ironWorker.exhausted).toBe(true);
            this.player1.endTurn();
            expect(this.bot.dice[0].level).toBe(Level.Basic);
            expect(this.starPrison.location).toBe('play area');
            expect(this.ironWorker.exhausted).toBe(true);
        });

        it('is freed when it has no class die', function () {
            this.player1.play(this.starPrison);
            this.player1.clickCard(this.ironWorker);
            this.player1.endTurn();
            expect(this.starPrison.location).toBe('discard');
        });
    });
});
