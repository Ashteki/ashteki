describe('Tripwire reaction spell', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['blue-jaguar', 'mist-spirit', 'iron-worker'],
                dicepool: ['natural']
            },
            player2: {
                phoenixborn: 'issa-brightmore',
                inPlay: ['flute-mage'],
                spellboard: ['summon-thunder-hulk'],
                dicepool: ['artifice', 'artifice', 'natural'],
                hand: ['tripwire']
            }
        });
    });

    it('exhausts an artifice die on a card to deal 2 damage to an attacker', function () {
        this.player2.attachDie(0, this.summonThunderHulk);
        expect(this.summonThunderHulk.isCharged).toBe(true);

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.issaBrightmore);
        this.player1.clickCard(this.ironWorker);
        this.player1.clickCard(this.mistSpirit);
        this.player1.clickPrompt('Done');

        expect(this.player2).toHavePrompt('Any Reactions to attackers being declared?');
        this.player2.clickCard(this.tripwire);
        this.player2.clickDieUpgrade(this.summonThunderHulk, 0);
        expect(this.player2).toBeAbleToSelect(this.ironWorker);
        expect(this.player2).toBeAbleToSelect(this.mistSpirit);
        expect(this.player2).not.toBeAbleToSelect(this.blueJaguar);
        expect(this.player2).not.toBeAbleToSelect(this.fluteMage);
        this.player2.clickCard(this.ironWorker);

        expect(this.tripwire.location).toBe('discard');
        expect(this.summonThunderHulk.dieUpgrades.length).toBe(0);
        expect(this.player2.dicepool.filter((d) => d.exhausted).length).toBe(2);
        expect(this.ironWorker.location).toBe('discard');
        expect(this.mistSpirit.damage).toBe(0);
    });

    it('is not offered when there is no artifice die on a card', function () {
        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.issaBrightmore);
        this.player1.clickCard(this.ironWorker);
        this.player1.clickPrompt('Done');

        expect(this.player2).toHavePrompt('Choose a blocker');
        this.player2.clickCard(this.tripwire);
        expect(this.tripwire.location).toBe('hand');
    });

    it('does not trigger on own attack', function () {
        this.player1.endTurn();
        this.player2.attachDie(0, this.summonThunderHulk);

        this.player2.clickPrompt('Attack');
        this.player2.clickCard(this.aradelSummergaard);
        this.player2.clickCard(this.fluteMage);
        this.player2.clickPrompt('Done');

        this.player2.clickCard(this.tripwire);
        expect(this.tripwire.location).toBe('hand');
    });
});
