describe('Bot Action Spells', function () {
    describe('Steady gaze example', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: ['summon-butterfly-monk']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'charm', 'charm'],
                    hand: ['steady-gaze', 'summon-false-demon'],
                    // both copies of the conjuration, as in a deck: a summon spell is worth its uses
                    archives: ['false-demon', 'false-demon']
                }
            });
        });

        it('bot should play spellbook if no target for SG', function () {
            this.player1.endTurn();

            expect(this.steadyGaze.location).toBe('hand'); // not played
            expect(this.summonFalseDemon.location).toBe('spellboard'); // played instead
        });
    });

    describe('a play condition', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'dimona-odinstar',
                    inPlay: [],
                    spellboard: [],
                    dicepool: ['charm', 'charm', 'illusion', 'illusion'],
                    hand: ['take-to-the-skies'],
                    archives: ['divinity-mount']
                }
            });
        });

        it('is not played for nothing: Take to the Skies with its phoenixborn ready', function () {
            // past round 1, where the Chained List holds Take to the Skies back anyway
            this.game.round = 2;
            this.player1.endTurn();

            expect(this.takeToTheSkies.location).toBe('hand');
            expect(this.divinityMount.location).toBe('archives');
        });

        it('is played when it holds: Take to the Skies with its phoenixborn exhausted', function () {
            this.game.round = 2;
            this.dimonaOdinstar.tokens.exhaustion = 1;
            this.player1.endTurn();

            expect(this.takeToTheSkies.location).toBe('discard');
            expect(this.divinityMount.location).toBe('play area');
        });
    });

    describe('Steady gaze priority', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['anchornaut', 'hammer-knight', 'flute-mage'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: ['summon-butterfly-monk']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    // it would rather attack Anchornaut with Iron Worker (attackWeight); this
                    // checks the spell's target
                    botProfile: 'attackLate',
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    spellboard: [],
                    dicepool: ['illusion', 'illusion', 'charm', 'charm'],
                    hand: ['steady-gaze']
                }
            });
        });

        it('bot should play to strongest unit', function () {
            this.player1.endTurn();
            expect(this.hammerKnight.exhausted).toBe(true);

            expect(this.anchornaut.exhausted).toBe(false);
            expect(this.fluteMage.exhausted).toBe(false);
            expect(this.ironWorker.exhausted).toBe(false);
            expect(this.steadyGaze.location).toBe('discard');
        });
    });

    describe('an action spell with no target to choose', function () {
        const setupKneel = (opposingUnits) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        inPlay: opposingUnits,
                        dicepool: ['natural', 'natural', 'charm', 'charm']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        phoenixborn: 'saria-guideman',
                        inPlay: [],
                        spellboard: [],
                        dicepool: ['divine', 'charm', 'charm', 'charm'],
                        hand: ['kneel']
                    }
                });
            };

        describe('when it has something to act on', function () {
            beforeEach(setupKneel(['hammer-knight', 'iron-worker']));

            it('is played', function () {
                this.player1.endTurn();
                expect(this.kneel.location).toBe('discard');
                expect(this.hammerKnight.exhausted).toBe(true);
                expect(this.ironWorker.exhausted).toBe(true);
            });
        });

        describe('when it has nothing to act on', function () {
            beforeEach(setupKneel([]));

            it('is not played', function () {
                this.player1.endTurn();
                expect(this.kneel.location).toBe('hand');
            });
        });
    });

    describe('Farewell, whose target depends on the dice paid', function () {
        const setupFarewell = (opposingUnits) =>
            function () {
                this.setupTest({
                    mode: 'bot',
                    allowSetup: true,
                    player1: {
                        phoenixborn: 'aradel-summergaard',
                        inPlay: opposingUnits,
                        dicepool: ['natural', 'natural', 'charm', 'charm'],
                        deck: ['purge', 'molten-gold', 'blink', 'summon-gilder']
                    },
                    player2: {
                        dummy: true,
                        bot: true,
                        phoenixborn: 'saria-guideman',
                        inPlay: [],
                        spellboard: [],
                        dicepool: ['charm', 'charm', 'illusion', 'illusion'],
                        hand: ['farewell']
                    }
                });
            };

        describe('with a unit whose life its charm dice can pay', function () {
            beforeEach(setupFarewell(['iron-worker']));

            // the bot does not yet choose X to fit the unit (it returns one die), so only the
            // play is checked: the target check used to crash before the dice were chosen
            it('is played', function () {
                this.player1.endTurn();
                expect(this.farewell.location).toBe('discard');
            });
        });

        describe('with only a unit whose life is more than its charm dice', function () {
            beforeEach(setupFarewell(['hammer-knight']));

            it('is not played', function () {
                this.player1.endTurn();
                expect(this.farewell.location).toBe('hand');
                expect(this.hammerKnight.location).toBe('play area');
            });
        });
    });
});
