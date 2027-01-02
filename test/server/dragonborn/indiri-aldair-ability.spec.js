describe('Indiri Aldair status Ability', function () {
    describe('With units', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'dragonborn',
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['blue-jaguar', 'mist-spirit'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    spellboard: ['summon-butterfly-monk']
                },
                player2: {
                    dummy: true,
                    phoenixborn: 'indiri-aldair',
                    behaviour: 'scatha-behaviour',
                    ultimate: 'indiri-ultimate',
                    spellboard: [],
                    inPlay: [],
                    dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                    threatZone: ['hunting-instincts'],
                    archives: ['whistling-arrow', 'burning-arrow']
                }
            });
            this.indiriAldair.tokens.status = 1;
        });

        it('puts one random arrow into play', function () {
            this.player1.endTurn();
            // start of turn ability trigger
            expect(this.player2.inPlay.length).toBe(1);
            expect(this.player2.archives.length).toBe(1);
        });
    });

    describe('With no arrows left in the conjuration pile', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'dragonborn',
                player1: {
                    phoenixborn: 'arren-frostpeak',
                    inPlay: ['cirrus-ranger'],
                    dicepool: ['astral', 'astral']
                },
                player2: {
                    dummy: true,
                    phoenixborn: 'indiri-aldair',
                    behaviour: 'scatha-behaviour',
                    ultimate: 'indiri-ultimate',
                    spellboard: [],
                    inPlay: ['volley-of-arrows'],
                    dicepool: ['dragon', 'dragon', 'dragon', 'dragon', 'dragon'],
                    threatZone: ['fletch'],
                    archives: []
                }
            });
        });

        it("Indiri's status ability does nothing", function () {
            this.indiriAldair.tokens.status = 1;
            this.volleyOfArrows.tokens.status = 0;

            expect(() => this.player1.endTurn()).not.toThrow();
            expect(this.game.activePlayer).toBe(this.player2.player);
            expect(this.indiriAldair.status).toBe(1);
        });

        it("Volley of Arrows' status ability does nothing", function () {
            this.indiriAldair.tokens.status = 0;
            this.volleyOfArrows.tokens.status = 1;

            expect(() => this.player1.endTurn()).not.toThrow();
            expect(this.game.activePlayer).toBe(this.player2.player);
            expect(this.volleyOfArrows.status).toBe(1);
        });
    });
});
