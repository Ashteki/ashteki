// nosuchmethod's games (2026-12-21): Bound Soul played Glory Aspirant and took nothing from its
// deck, as the choice policy scored a card moved to hand (a move, not a returnToHand) as
// neither help nor harm, and its optional target was left empty
describe('Bot playing Glory Aspirant', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['hammer-knight'],
                dicepool: ['natural', 'natural']
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'dimona-odinstar',
                inPlay: [],
                spellboard: [],
                hand: ['glory-aspirant'],
                // Shield Mage has no divine power cost
                deck: ['radiant-light', 'shield-mage', 'holy-knight'],
                dicepool: ['divine', 'divine', 'divine', 'divine']
            }
        });
    });

    it('takes a divine power cost card from its deck', function () {
        this.player1.endTurn();
        expect(this.gloryAspirant.location).toBe('play area');
        const taken = [this.radiantLight, this.holyKnight].filter((c) => c.location === 'hand');
        expect(taken.length).toBe(1);
        expect(this.shieldMage.location).toBe('deck');
    });
});
