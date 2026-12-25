describe("a game's record of a published deck", function () {
    beforeEach(function () {
        this.setupTest({
            player1: { phoenixborn: 'aradel-summergaard' },
            player2: { phoenixborn: 'coal-roarkwin' }
        });
    });

    it('has the share id for the player who played one, and only them', function () {
        this.player1.player.deckData.shareId = 'share1';

        const { players } = this.game.getSaveState();
        const record = (name) => players.find((p) => p.name === name);

        expect(record(this.player1.name).shareId).toBe('share1');
        expect('shareId' in record(this.player2.name)).toBe(false);
    });
});
