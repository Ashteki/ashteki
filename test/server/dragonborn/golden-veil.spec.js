describe('Golden Veil against Scatha', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'dragonborn',
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: [],
                spellboard: [],
                dicepool: ['charm', 'natural'],
                hand: ['golden-veil']
            },
            player2: {
                dummy: true,
                phoenixborn: 'scatha-kalani',
                behaviour: 'scatha-behaviour',
                ultimate: 'scatha-ultimate',
                inPlay: [],
                spellboard: [],
                threatZone: ['birdhunter'],
                dicepool: ['rage', 'rage', 'rage', 'rage', 'rage']
            }
        });
    });

    it('Poach with no unit to target damages the phoenixborn', function () {
        // Poach's unit target was null with no units in play, and Golden Veil threw reading it
        this.scathaKalani.tokens.status = 1;
        expect(() => this.player1.endTurn()).not.toThrow();

        expect(this.coalRoarkwin.damage).toBe(1);
        expect(this.player1).not.toBeAbleToSelect(this.goldenVeil);
    });
});
