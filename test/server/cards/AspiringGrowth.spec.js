describe('Aspiring Growth', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'maeve-luminvale',
                inPlay: ['hammer-knight'],
                dicepool: ['natural', 'natural'],
                hand: ['aspiring-growth']
            },
            player2: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['mist-spirit'],
                spellboard: []
            }
        });
    });

    it('attaches to a unit with 1 attack or less, for a main action and a die', function () {
        this.player1.play(this.aspiringGrowth);
        expect(this.player1).toBeAbleToSelect(this.mistSpirit);
        expect(this.player1).not.toBeAbleToSelect(this.hammerKnight);

        this.player1.clickCard(this.mistSpirit);

        expect(this.mistSpirit.upgrades).toContain(this.aspiringGrowth);
        expect(this.mistSpirit.attack).toBe(3);
        expect(this.player1.actions.main).toBe(false);
        expect(this.player1.dicepool.filter((d) => d.exhausted).length).toBe(1);
    });

    it('gives back the main action and the die when cancelled', function () {
        this.player1.play(this.aspiringGrowth);
        this.player1.clickCancel();

        expect(this.aspiringGrowth.location).toBe('hand');
        expect(this.player1.dicepool.some((d) => d.exhausted)).toBe(false);
        expect(this.player1.actions.main).toBe(true);
        expect(this.player1.actions.side).toBe(1);
        expect(this.player1).toHaveDefaultPrompt();

        // and it can be played after all
        this.player1.play(this.aspiringGrowth);
        this.player1.clickCard(this.mistSpirit);
        expect(this.mistSpirit.upgrades).toContain(this.aspiringGrowth);
        expect(this.player1.actions.main).toBe(false);
    });
});
