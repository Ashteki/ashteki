describe('Dice history', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: [],
                dicepool: ['natural', 'charm', 'ceremonial', 'charm', 'natural', 'illusion'],
                spellboard: []
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: [],
                spellboard: [],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });

        this.made = this.player1.dicepool.map((d) => d.uuid);
    });

    it('lists the dice in the order they were made, every round', function () {
        const player = this.player1.player;

        player.rerollAllDice(1);
        player.rerollAllDice(2);

        expect(player.diceHistory[1].map((d) => d.uuid)).toEqual(this.made);
        expect(player.diceHistory[2].map((d) => d.uuid)).toEqual(this.made);
    });

    it('does not change how the dice pool itself is sorted', function () {
        const player = this.player1.player;

        player.rerollAllDice(1);

        const sorted = [...player.dice];
        player.sortDice();
        expect(player.dice).toEqual(sorted);
    });
});
