const BotGameRunner = require('../../../server/game/solo/BotGameRunner');

describe('Bot dice powers', function () {
    const setup = (botProfile) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight', 'anchornaut'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile,
                    // no charm die, so no Heart's Pull
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: [],
                    hand: [],
                    dicepool: ['natural', 'illusion', 'illusion', 'illusion']
                }
            });
            this.player2.dicepool[0].level = 'power';
        };

    describe('with dicePowers, a natural power die and a 1-life opposing unit', function () {
        beforeEach(setup('default'));

        it('destroys that unit with the die power', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('discard');
            expect(this.hammerKnight.damage).toBe(0);
            expect(this.player2.dicepool[0].exhausted).toBe(true);
        });
    });

    describe('without dicePowers', function () {
        beforeEach(setup('baseline'));

        it('does not use the die power', function () {
            this.player1.endTurn();
            expect(this.anchornaut.location).toBe('play area');
            expect(this.player2.dicepool[0].exhausted).toBe(false);
        });
    });

    describe('with moreDicePowers', function () {
        // the round ends after the bot's turn (both players pass), and hosted dice go back to
        // the pool, so where a die went is read from the chat
        const chat = (game) => BotGameRunner.chatLog(game);

        const setupPower = (botProfile, magic, botInPlay = [], deck = []) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        inPlay: ['hammer-knight', 'anchornaut'],
                        dicepool: ['natural', 'natural', 'charm', 'charm']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        botProfile,
                        // Saria's Heart's Pull would spend a charm die; Aradel's ability needs
                        // a natural die
                        phoenixborn: 'aradel-summergaard',
                        inPlay: botInPlay,
                        spellboard: [],
                        hand: [],
                        deck,
                        dicepool: [magic, 'illusion', 'illusion', 'illusion']
                    }
                });
                this.die = this.player2.dicepool[0];
                this.die.level = 'power';
            };

        describe('a charm power die', function () {
            beforeEach(setupPower('dicePowersMore', 'charm'));

            it('goes on the opposing unit with the most attack', function () {
                this.player1.endTurn();
                expect(chat(this.game)).toContain(
                    'player2 attaches charm power die to Hammer Knight'
                );
            });
        });

        describe('a divine power die', function () {
            beforeEach(setupPower('dicePowersMore', 'divine', ['iron-worker']));

            it('goes on its own unit', function () {
                this.player1.endTurn();
                expect(chat(this.game)).toContain(
                    'player2 attaches divine power die to Iron Worker'
                );
            });
        });

        describe('a sympathy power die', function () {
            beforeEach(setupPower('dicePowersMore', 'sympathy', [], Array(10).fill('anchornaut')));

            it('draws a card', function () {
                const deck = this.player2.deck.length;
                this.player1.endTurn();
                expect(this.die.exhausted).toBe(true);
                expect(this.player2.deck.length).toBe(deck - 1);
            });
        });

        describe('without the setting', function () {
            beforeEach(setupPower('default', 'charm'));

            it('does not use the charm power', function () {
                this.player1.endTurn();
                expect(this.die.exhausted).toBe(false);
                expect(this.hammerKnight.dieUpgrades.length).toBe(0);
            });
        });
    });
});
