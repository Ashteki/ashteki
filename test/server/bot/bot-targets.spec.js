describe('Bot targets', function () {
    describe('Exhortation with only one unit', function () {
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
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    hand: ['exhortation'],
                    dicepool: ['natural', 'natural', 'charm', 'charm', 'sympathy', 'sympathy']
                }
            });
        });

        it('cancels the spell without an error when the second unit cannot be chosen', function () {
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.game.reportError).not.toHaveBeenCalled();
            // no attack bonus was given; the turn carried on to an attack and back to player 1
            expect(this.ironWorker.attack).toBe(2);
            expect(this.player1).toHaveDefaultPrompt();
        });
    });

    describe('Keen 1 with no basic die to raise, against Vanish', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'rin-northfell',
                    inPlay: [],
                    dicepool: ['charm', 'natural', 'illusion'],
                    hand: ['vanish']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'orrick-gilstream',
                    inPlay: [],
                    spellboard: ['summon-fox-spirit'],
                    archives: ['fox-spirit'],
                    dicepool: ['illusion', 'time', 'time']
                }
            });
            // a class die the bot could raise, but its die strategy only picks basics
            this.player2.dicepool[1].level = 'class';
        });

        it('summons without an error from Vanish checking the empty die target', function () {
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.foxSpirit.location).toBe('play area');
            expect(this.game.reportError).not.toHaveBeenCalled();
        });
    });

    describe('a damage ability', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'saria-guideman',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker', 'iron-worker', 'iron-worker'],
                    hand: [],
                    dicepool: ['natural', 'natural', 'natural', 'natural']
                }
            });
            this.player2.dicepool.forEach((d) => (d.level = 'class'));
        });

        it("damages an opponent's unit, not its own", function () {
            this.player1.endTurn();
            expect(this.aradelSummergaard.exhausted).toBe(true); // Water Blast used
            expect(this.hammerKnight.damage).toBe(2);
            expect(this.player2.player.unitsInPlay.every((u) => u.damage === 0)).toBe(true);
        });
    });

    describe('Strengthen', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    spellboard: ['strengthen'],
                    hand: [],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                }
            });
        });

        it("raises its own unit's attack, not an opponent's", function () {
            this.player1.endTurn();
            expect(this.strengthen.exhausted).toBe(true);
            expect(this.hammerKnight.attack).toBe(3);
            expect(this.ironWorker.attack).toBe(4);
        });
    });

    describe('Empower, focused, with no unit worth taking tokens from', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight'],
                    dicepool: ['natural', 'natural', 'charm', 'charm']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'saria-guideman',
                    inPlay: ['iron-worker'],
                    spellboard: ['empower', 'empower'],
                    hand: [],
                    // no charm die, so no Heart's Pull
                    dicepool: ['natural', 'natural', 'sympathy', 'sympathy']
                }
            });
            this.player2.dicepool.forEach((d) => (d.level = 'class'));
        });

        it('casts it, and skips the optional choice without an error', function () {
            spyOn(this.game, 'reportError');
            this.player1.endTurn();
            expect(this.game.reportError).not.toHaveBeenCalled();
            expect(this.ironWorker.tokens.status).toBe(1);
        });
    });
    describe('an optional target it leaves empty', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['hammer-knight', 'iron-worker'],
                    dicepool: ['natural', 'natural']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    phoenixborn: 'rimea-careworn',
                    inPlay: ['umbral-acrobat', 'mist-spirit'],
                    dicepool: ['illusion', 'illusion', 'natural', 'natural']
                }
            });
        });

        it("acts on no card, not the last one the policy looked at (Umbral Acrobat's Invert)", function () {
            // the bot attacks with Umbral Acrobat and finds no unit worth inverting
            this.player1.endTurn();
            expect(this.umbralAcrobat.isAttacker).toBe(true);
            for (const card of [this.mistSpirit, this.hammerKnight, this.ironWorker]) {
                expect(card.getEffects('setAttack').length).toBe(0);
            }

            // the attack goes on: player 1 is asked to guard
            expect(this.player1).toHavePrompt('Choose a guard?');
        });
    });
});
