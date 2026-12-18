const BotGameRunner = require('../../../server/game/solo/BotGameRunner');

describe('Bot turns', function () {
    const setup = (botOptions) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['mist-spirit'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: Object.assign(
                    {
                        dummy: true,
                        bot: true,
                        phoenixborn: 'saria-guideman',
                        spellboard: [],
                        // no charm die, so no Heart's Pull
                        dicepool: ['illusion', 'illusion', 'natural', 'natural']
                    },
                    botOptions
                )
            });
        };

    describe('with nothing to play and a unit that can attack', function () {
        beforeEach(setup({ inPlay: ['iron-worker'], hand: [], botProfile: 'baseline' }));

        it('attacks the phoenixborn with the baseline profile, and player 1 is asked to block', function () {
            this.player1.endTurn();
            expect(this.ironWorker.isAttacker).toBe(true);
            expect(this.player1).toHavePrompt('Choose a blocker');
        });
    });

    describe('with nothing to play and no units', function () {
        beforeEach(setup({ inPlay: [], hand: [] }));

        it('passes its main action, which ends the round as player 1 passed too', function () {
            this.player1.endTurn();
            expect(this.player2.player.passedMain).toBe(true);
            expect(this.player1).toHavePrompt('Select dice to keep');
        });
    });

    describe('at the end of the round, with power dice ready', function () {
        beforeEach(setup({ inPlay: [], hand: [] }));

        it('keeps its ready power dice', function () {
            const dice = this.player2.dicepool;
            dice.forEach((d) => (d.level = 'basic'));
            // two ready illusion power dice (the default bot does not use their power), and an
            // exhausted natural one, which cannot be kept
            dice[0].level = 'power';
            dice[1].level = 'power';
            dice[3].level = 'power';
            dice[3].exhaust();

            this.player1.endTurn(); // the bot passes too, so the round ends
            this.player1.clickDone(); // player 1 keeps no dice

            const kept = BotGameRunner.chatLog(this.game).filter((m) => / keeps /.test(m));
            expect(kept).toContain('player2 keeps 2 dice : illusion power die,illusion power die');
        });
    });

    describe('with a phoenixborn action and nothing to target', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: []
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'odette-diamondcrest',
                    inPlay: [],
                    hand: [],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'natural', 'natural']
                }
            });
        });

        it('does not spend its main action on it', function () {
            this.player1.endTurn();
            expect(this.odetteDiamondcrest.exhausted).toBe(false);
            expect(this.player2.player.passedMain).toBe(true);
        });
    });

    describe('with a card to play', function () {
        beforeEach(setup({ inPlay: [], hand: ['summon-false-demon'] }));

        it('plays it, then ends its turn without passing', function () {
            this.player1.endTurn();
            expect(this.summonFalseDemon.location).toBe('spellboard');
            expect(this.player2.player.passedMain).toBe(false);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });
});

describe('Bot fatigue', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: [],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                deck: ['iron-worker', 'iron-worker', 'iron-worker', 'iron-worker', 'iron-worker']
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'saria-guideman',
                inPlay: [],
                hand: [],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });
        this.game.disableFatigue = false;
        this.player2.player.deck = [];
    });

    it('takes fatigue damage when it cannot draw up to 5, as a human does', function () {
        this.player1.endTurn(); // both pass, so the round ends
        this.player1.clickDone(); // keep no dice
        expect(this.sariaGuideman.damage).toBeGreaterThan(0);
    });
});
