describe('Bot defence', function () {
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
                inPlay: ['iron-worker', 'anchornaut'],
                dicepool: ['natural', 'natural', 'charm', 'charm']
            }
        });
    });

    it('chooses its defenders without an error when its phoenixborn is attacked', function () {
        spyOn(this.game, 'reportError');
        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.sariaGuideman);
        this.player1.clickCard(this.hammerKnight);
        this.player1.clickPrompt('Done');

        expect(this.game.reportError).not.toHaveBeenCalled();
        expect(this).toHaveRecentChatMessage('player2 has chosen defenders', 6);
    });
});
