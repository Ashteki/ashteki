const { ChainedList } = require('../../../server/game/chained');

describe('Bot and the Chained List', function () {
    describe('playing chained cards', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'bot',
                allowSetup: true,
                player1: {
                    phoenixborn: 'aradel-summergaard',
                    inPlay: ['iron-worker'],
                    dicepool: ['natural', 'natural', 'charm', 'charm'],
                    hand: ['molten-gold']
                },
                player2: {
                    dummy: true,
                    bot: true,
                    botProfile: 'default',
                    phoenixborn: 'saria-guideman',
                    inPlay: ['hammer-knight'],
                    spellboard: ['summon-butterfly-monk'],
                    dicepool: ['sympathy', 'sympathy', 'charm', 'charm', 'natural'],
                    hand: ['river-skald', 'golden-veil'],
                    archives: ['butterfly-monk']
                }
            });

            this.playable = (card) =>
                this.player2.player.getAllActions().some((action) => action.card === card);
        });

        afterEach(function () {
            const index = ChainedList.indexOf('butterfly-monk');
            if (index >= 0) {
                ChainedList.splice(index, 1);
            }
        });

        it('does not play a chained card in the first round', function () {
            expect(this.game.round).toBe(1);
            expect(this.playable(this.riverSkald)).toBe(false);
        });

        it('plays it from the second round', function () {
            this.game.round = 2;
            expect(this.playable(this.riverSkald)).toBe(true);
        });

        it('does not bring a chained conjuration into play in the first round', function () {
            expect(this.playable(this.summonButterflyMonk)).toBe(true);

            ChainedList.push('butterfly-monk');
            expect(this.playable(this.summonButterflyMonk)).toBe(false);

            this.game.round = 2;
            expect(this.playable(this.summonButterflyMonk)).toBe(true);
        });

        it('does not play a chained reaction spell in the first round', function () {
            this.player1.clickCard(this.moltenGold);
            this.player1.clickPrompt('Play this action');
            this.player1.clickCard(this.hammerKnight);

            expect(this.goldenVeil.location).toBe('hand');
            expect(this.hammerKnight.damage).toBe(3);
        });

        it('plays a chained reaction spell from the second round', function () {
            this.game.round = 2;
            this.player1.clickCard(this.moltenGold);
            this.player1.clickPrompt('Play this action');
            this.player1.clickCard(this.hammerKnight);

            expect(this.goldenVeil.location).toBe('discard');
            expect(this.hammerKnight.damage).toBe(0);
        });
    });
});
