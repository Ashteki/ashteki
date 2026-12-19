describe('Bot returning cards from its discard pile', function () {
    describe("Moon's Blessing with a ready spell in the discard pile", function () {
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
                    phoenixborn: 'victoria-glassfire',
                    inPlay: ['iron-worker'],
                    hand: ['moons-blessing'],
                    discard: ['summon-cerulean-diver'],
                    archives: ['cerulean-diver', 'cerulean-diver'],
                    dicepool: ['sympathy', 'sympathy', 'sympathy', 'sympathy']
                }
            });
        });

        it('takes the ready spell back as it attaches', function () {
            this.player1.endTurn();
            expect(this.moonsBlessing.location).toBe('play area');
            expect(this.summonCeruleanDiver.location).not.toBe('discard');
        });
    });
});
