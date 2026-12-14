describe('Propagate', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['mist-spirit']
            },
            player2: {
                phoenixborn: 'maeve-luminvale',
                inPlay: ['snapseed'],
                hand: ['propagate'],
                dicepool: ['natural', 'natural'],
                archives: ['snapseed']
            }
        });
    });

    it('summons 2 snapseeds when a conjuration you control is destroyed', function () {
        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.snapseed);
        this.player1.clickCard(this.mistSpirit);
        this.player2.clickPrompt('Done'); // no guard
        this.player2.clickPrompt('No'); // no counter

        expect(this.snapseed.location).toBe('archives');
        this.player2.clickCard(this.propagate);

        expect(this.propagate.location).toBe('discard');
        const snapseeds = this.player2.inPlay.filter((c) => c.id === 'snapseed');
        expect(snapseeds.length).toBe(2);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('does not exhaust a returned snapseed for countering before it was destroyed', function () {
        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.snapseed);
        this.player1.clickCard(this.mistSpirit);
        this.player2.clickPrompt('Done'); // no guard
        this.player2.clickPrompt('Yes'); // counter

        expect(this.snapseed.location).toBe('archives');
        this.player2.clickCard(this.propagate);

        const snapseeds = this.player2.inPlay.filter((c) => c.id === 'snapseed');
        expect(snapseeds.length).toBe(2);
        expect(snapseeds).toContain(this.snapseed); // the destroyed snapseed came back
        snapseeds.forEach((s) => expect(s.exhausted).toBe(false));
        expect(this.mistSpirit.exhausted).toBe(true);
        expect(this.player1).toHaveDefaultPrompt();
    });
});
