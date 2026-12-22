describe('Nullify reaction spell', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['iron-worker', 'mist-spirit'],
                dicepool: ['natural', 'natural']
            },
            player2: {
                phoenixborn: 'ethias-hollowbrook',
                inPlay: ['flute-mage'],
                dicepool: ['illusion', 'illusion', 'natural'],
                hand: ['nullify']
            }
        });
    });

    it('reduces a target unit attack by 2 until the end of the turn', function () {
        const attack = this.ironWorker.attack;

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.ethiasHollowbrook);
        this.player1.clickCard(this.ironWorker);
        this.player1.clickPrompt('Done');

        expect(this.player2).toHavePrompt('Any Reactions to attackers being declared?');
        this.player2.clickCard(this.nullify);
        expect(this.player2).toBeAbleToSelect(this.ironWorker);
        expect(this.player2).toBeAbleToSelect(this.mistSpirit);
        expect(this.player2).toBeAbleToSelect(this.fluteMage);
        expect(this.player2).not.toBeAbleToSelect(this.ethiasHollowbrook);
        this.player2.clickCard(this.ironWorker);

        expect(this.nullify.location).toBe('discard');
        expect(this.ironWorker.attack).toBe(attack - 2);

        this.player2.clickDone(); // no blockers
        expect(this.ironWorker.attack).toBe(attack - 2);

        this.player1.endTurn();
        expect(this.ironWorker.attack).toBe(attack);
    });

    it('can be played on own attack', function () {
        const attack = this.ironWorker.attack;
        this.player1.endTurn();

        this.player2.clickPrompt('Attack');
        this.player2.clickCard(this.aradelSummergaard);
        this.player2.clickCard(this.fluteMage);
        this.player2.clickPrompt('Done');

        expect(this.player2).toHavePrompt('Any Reactions to attackers being declared?');
        this.player2.clickCard(this.nullify);
        this.player2.clickCard(this.ironWorker);

        expect(this.nullify.location).toBe('discard');
        expect(this.ironWorker.attack).toBe(attack - 2);
        expect(this.player1).toHavePrompt('Choose a blocker');
    });
});
