describe('Shining Hydra', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'xander-heartsblood',
                inPlay: ['shining-hydra'],
                dicepool: ['natural', 'divine'],
                archives: ['shining-hydra-head']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['hammer-knight'],
                spellboard: []
            }
        });
    });

    it('cannot Regenerate Heads without a wound', function () {
        this.player1.clickCard(this.shiningHydra);

        expect(this.player1).not.toHavePromptButton('Regenerate Heads');
        expect(this.shiningHydra.upgrades.length).toBe(0);
        expect(this.player1.player.actions.side).toBe(1);
    });

    it('Regenerate Heads removes a wound to attach a head', function () {
        this.shiningHydra.tokens.damage = 2;
        this.player1.clickCard(this.shiningHydra);
        this.player1.clickPrompt('Regenerate Heads');

        expect(this.shiningHydra.damage).toBe(1);
        expect(this.shiningHydra.upgrades.length).toBe(1);
        expect(this.shiningHydra.attack).toBe(2);
        expect(this.player1.player.actions.side).toBe(0);
    });
});
