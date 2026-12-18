describe('Bot meditation', function () {
    const setup = (botProfile, deckSize = 10) =>
        function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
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
                    hand: ['frost-fang'],
                    deck: Array(deckSize).fill('anchornaut'),
                    dicepool: ['natural', 'natural', 'illusion', 'illusion']
                }
            });
            // Frost Fang needs two natural class dice
            this.player2.dicepool.forEach((d) => (d.level = 'basic'));
        };

    describe('with meditateForDice, a card it cannot pay for', function () {
        beforeEach(setup('default'));

        it('meditates two cards from the top of its deck for the dice, then plays it', function () {
            this.player1.endTurn();
            expect(this.frostFang.location).toBe('play area');
            expect(this.player2.discard.length).toBe(2);
            expect(this.player2.deck.length).toBe(8);
            expect(this.player2.player.actions.side).toBe(0);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe('with meditateForDice, and a die left selected by an earlier prompt', function () {
        beforeEach(setup('default'));

        it('meditates without an error', function () {
            this.player2.player.setSelectedDice([this.player2.dicepool[3]]);
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.game.reportError).not.toHaveBeenCalled();
            expect(this.frostFang.location).toBe('play area');
        });
    });

    describe('with meditateForDice, and few cards left in its deck', function () {
        beforeEach(setup('default', 5));

        it('does not meditate', function () {
            this.player1.endTurn();
            expect(this.frostFang.location).toBe('hand');
            expect(this.player2.deck.length).toBe(5);
        });
    });

    describe('with meditateFromHand, and few cards left in its deck', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'handMeditation',
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: [],
                    // Ice Trap is a reaction spell: no use in its turn
                    hand: ['frost-fang', 'ice-trap', 'ice-trap'],
                    deck: Array(5).fill('anchornaut'),
                    dicepool: ['natural', 'natural', 'illusion', 'illusion']
                }
            });
            this.player2.dicepool.forEach((d) => (d.level = 'basic'));
        });

        it('meditates cards from hand for the dice, then plays the card', function () {
            this.player1.endTurn();
            expect(this.frostFang.location).toBe('play area');
            expect(this.player2.deck.length).toBe(5);
            expect(this.player2.discard.map((c) => c.id)).toEqual(['ice-trap', 'ice-trap']);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe('with meditateFromHand, few cards in its deck and no other card in hand', function () {
        beforeEach(setup('handMeditation', 5));

        it('does not meditate the card it wants to play', function () {
            this.player1.endTurn();
            expect(this.frostFang.location).toBe('hand');
            expect(this.player2.deck.length).toBe(5);
        });
    });

    describe('without meditateForDice', function () {
        beforeEach(setup('baseline'));

        it('does not meditate', function () {
            this.player1.endTurn();
            expect(this.frostFang.location).toBe('hand');
            expect(this.player2.discard.length).toBe(0);
        });
    });

    describe('with meditateForDice, a ready spell it cannot pay for', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: [],
                    spellboard: ['summon-frost-frog'],
                    archives: ['frost-frog'],
                    hand: [],
                    deck: Array(10).fill('anchornaut'),
                    dicepool: ['natural', 'illusion', 'illusion', 'illusion']
                }
            });
            // the summon needs a natural power die
            this.player2.dicepool.forEach((d) => (d.level = 'basic'));
        });

        it('meditates a card for the die, then uses the spell', function () {
            this.player1.endTurn();
            expect(this.player2.discard.length).toBe(1);
            expect(this.player2.inPlay.map((c) => c.id)).toContain('frost-frog');
            expect(this.summonFrostFrog.exhausted).toBe(true);
        });
    });

    describe('a card it can pay for, and a better one it cannot', function () {
        const setupBetter = (botProfile) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        dicepool: ['natural', 'natural', 'charm', 'charm']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        botProfile,
                        phoenixborn: 'saria-guideman',
                        inPlay: [],
                        spellboard: [],
                        hand: ['frost-fang', 'anchornaut'],
                        deck: Array(10).fill('anchornaut'),
                        dicepool: ['natural', 'natural', 'illusion', 'illusion']
                    }
                });
                // Frost Fang needs two natural class dice; Anchornaut needs one basic
                this.player2.dicepool.forEach((d) => (d.level = 'basic'));
            };

        describe('with meditateForBetter', function () {
            beforeEach(setupBetter('meditateMore'));

            it('meditates for the better card and plays it first', function () {
                this.player1.endTurn();
                expect(this.frostFang.location).toBe('play area');
                expect(this.player2.discard.length).toBe(2);
            });
        });

        describe('without meditateForBetter or meditateForRound (meditateLate)', function () {
            beforeEach(setupBetter('meditateLate'));

            it('plays the card it can pay for', function () {
                this.player1.endTurn();
                expect(this.anchornaut.location).toBe('play area');
                expect(this.frostFang.location).toBe('hand');
                expect(this.player2.discard.length).toBe(0);
            });
        });

        describe('with meditateForRound (default)', function () {
            beforeEach(setupBetter('default'));

            it('meditates first so its dice pay for both, then plays the better', function () {
                this.player1.endTurn();
                expect(this.player2.discard.length).toBe(2);
                expect(this.frostFang.location).toBe('play area');
                expect(this.anchornaut.location).toBe('hand');
            });
        });
    });
});
