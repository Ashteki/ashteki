describe('Scrap Hound', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'tash-cantasita',
                inPlay: ['scrap-hound', 'iron-worker'],
                spellboard: ['summon-scrap-hound', 'summon-thunder-hulk'],
                dicepool: ['artifice', 'artifice', 'natural', 'natural']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['anchornaut'],
                spellboard: ['summon-iron-rhino'],
                dicepool: ['natural']
            }
        });
    });

    it('places an exhausted artifice die onto a ready spell when declared as an attacker', function () {
        this.player1.dicepool[0].exhaust();

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.coalRoarkwin);
        this.player1.clickCard(this.scrapHound);
        this.player1.clickPrompt('Done');

        expect(this.player1).toHavePrompt('Any Reactions to attackers being declared?');
        this.player1.clickCard(this.scrapHound);

        expect(this.player1).toHavePrompt('Choose a ready spell to place the die on');
        expect(this.player1).toBeAbleToSelect(this.summonScrapHound);
        expect(this.player1).toBeAbleToSelect(this.summonThunderHulk);
        expect(this.player1).not.toBeAbleToSelect(this.scrapHound);
        expect(this.player1).not.toBeAbleToSelect(this.ironWorker);
        expect(this.player1).not.toBeAbleToSelect(this.tashCantasita);
        expect(this.player1).not.toBeAbleToSelect(this.summonIronRhino);
        this.player1.clickCard(this.summonThunderHulk);

        expect(this.summonThunderHulk.isCharged).toBe(true);
        expect(this.summonThunderHulk.dieUpgrades.length).toBe(1);
        expect(this.summonScrapHound.dieUpgrades.length).toBe(0);
        expect(this.player1.dicepool.length).toBe(3);
        // the ready artifice die stays in the pool
        expect(this.player1.dicepool.some((d) => d.magic === 'artifice' && !d.exhausted)).toBe(
            true
        );
        expect(this.player2).toHavePrompt('Choose a blocker');
    });

    it('may be declined', function () {
        this.player1.dicepool[0].exhaust();

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.coalRoarkwin);
        this.player1.clickCard(this.scrapHound);
        this.player1.clickPrompt('Done');

        expect(this.player1).toHavePrompt('Any Reactions to attackers being declared?');
        this.player1.clickNone();

        expect(this.player1.dicepool.length).toBe(4);
        expect(this.summonThunderHulk.dieUpgrades.length).toBe(0);
        expect(this.summonScrapHound.dieUpgrades.length).toBe(0);
        expect(this.player2).toHavePrompt('Choose a blocker');
    });

    it('is not offered when there is no exhausted artifice die', function () {
        this.player1.dicepool[2].exhaust(); // exhausted natural die only

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.coalRoarkwin);
        this.player1.clickCard(this.scrapHound);
        this.player1.clickPrompt('Done');

        expect(this.player1).not.toHavePrompt('Any Reactions to attackers being declared?');
        expect(this.player2).toHavePrompt('Choose a blocker');
        expect(this.player1.dicepool.length).toBe(4);
    });

    it('does not trigger when another unit attacks', function () {
        this.player1.dicepool[0].exhaust();

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.coalRoarkwin);
        this.player1.clickCard(this.ironWorker);
        this.player1.clickPrompt('Done');

        expect(this.player1).not.toHavePrompt('Any Reactions to attackers being declared?');
        expect(this.player2).toHavePrompt('Choose a blocker');
        expect(this.player1.dicepool.length).toBe(4);
    });

    it('is not offered when there is no ready spell to place the die on', function () {
        this.player1.moveCard(this.summonScrapHound, 'discard');
        this.player1.moveCard(this.summonThunderHulk, 'discard');
        this.player1.dicepool[0].exhaust();

        this.player1.clickPrompt('Attack');
        this.player1.clickCard(this.coalRoarkwin);
        this.player1.clickCard(this.scrapHound);
        this.player1.clickPrompt('Done');

        expect(this.player1).not.toHavePrompt('Any Reactions to attackers being declared?');
        expect(this.player2).toHavePrompt('Choose a blocker');
        expect(this.player1.dicepool.length).toBe(4);
    });
});
