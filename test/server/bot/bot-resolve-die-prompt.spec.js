const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const BotDicePromptStrategy = require('../../../server/game/solo/BotDicePromptStrategy');

// nosuchmethod's games (2026-12-21): the bot played Rayward Recruit and Shining Stag Mount and
// left its exhausted divine dice in the pool, as the die prompt took its first basic die, a
// ready one the prompt could not take
describe('Bot choosing dice to resolve their powers', function () {
    // a ready basic die first, then exhausted dice of the levels given, then a ready class die
    // to pay with
    const setup = (hand, exhausted) =>
        function () {
            const levels = ['basic', ...exhausted, 'class'];
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    spellboard: [],
                    hand,
                    dicepool: levels.map(() => 'divine')
                }
            });
            levels.forEach((level, i) => {
                const die = this.player2.dicepool[i];
                die.level = level;
                if (i > 0 && i <= exhausted.length) {
                    die.exhaust();
                }
            });
        };
    const attached = (game) =>
        BotGameRunner.chatLog(game).filter((line) => /attaches divine/.test(line));

    describe('Rayward Recruit with exhausted divine power, class and basic dice', function () {
        beforeEach(setup(['rayward-recruit'], ['power', 'class', 'basic']));

        it('attaches one to a unit', function () {
            this.player1.endTurn();
            expect(this.raywardRecruit.location).toBe('play area');
            expect(attached(this.game).length).toBe(1);
        });

        // in a game the die resolved can be one the action scorer left as the action's target,
        // so the prompt's own answer is tested here: a single-die prompt has no numDice
        it('selects a legal die in the prompt', function () {
            const legal = this.player2.dicepool.filter((d) => d.exhausted);
            const selected = [];
            const prompt = {
                properties: { owner: 'self', gameAction: [{ name: 'resolveDie' }] },
                selector: { numDice: 1, getAllLegalTargets: () => legal },
                context: {},
                selectDie: (die) => selected.push(die),
                fireOnSelect: () => true
            };
            new BotDicePromptStrategy(this.player2.player).execute(prompt);
            expect(selected).toEqual([legal[0]]);
        });
    });

    describe('Blessing of Lightning with exhausted divine power and class dice', function () {
        beforeEach(setup(['blessing-of-lightning'], ['power', 'class']));

        it('resolves them all', function () {
            this.player1.endTurn();
            expect(this.blessingOfLightning.location).toBe('discard');
            // and the class die it paid with
            expect(attached(this.game).length).toBe(3);
        });
    });
});
