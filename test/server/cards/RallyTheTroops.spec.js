describe('Rally the Troops', function () {
    beforeEach(function () {
        this.setupTest({
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'iron-worker', 'hammer-knight'],
                dicepool: ['divine', 'divine', 'natural'],
                hand: ['rally-the-troops']
            },
            player2: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['mist-spirit']
            }
        });

        this.aradelSummergaard.tokens.damage = 4;
        this.anchornaut.exhaust();
        this.ironWorker.exhaust();
    });

    it('returns the chosen exhausted allies to hand and heals that many wounds', function () {
        this.player1.clickCard(this.rallyTheTroops);
        this.player1.clickPrompt('Play this action');
        this.player1.clickDie(0);
        expect(this.player1).toBeAbleToSelect(this.anchornaut);
        expect(this.player1).toBeAbleToSelect(this.ironWorker);
        expect(this.player1).not.toBeAbleToSelect(this.hammerKnight);
        this.player1.clickCard(this.anchornaut);
        this.player1.clickCard(this.ironWorker);
        this.player1.clickDone();

        expect(this.anchornaut.location).toBe('hand');
        expect(this.ironWorker.location).toBe('hand');
        expect(this.hammerKnight.location).toBe('play area');
        expect(this.aradelSummergaard.damage).toBe(2);
        expect(this.player1).toHaveDefaultPrompt();
    });

    it('does nothing when no ally is chosen', function () {
        this.player1.clickCard(this.rallyTheTroops);
        this.player1.clickPrompt('Play this action');
        this.player1.clickDie(0);
        this.player1.clickDone();

        expect(this.anchornaut.location).toBe('play area');
        expect(this.ironWorker.location).toBe('play area');
        expect(this.aradelSummergaard.damage).toBe(4);
        expect(this.player1).toHaveDefaultPrompt();
    });
});

describe('Rally the Troops played by a bot', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'coal-roarkwin',
                inPlay: ['mist-spirit'],
                dicepool: ['natural', 'natural']
            },
            player2: {
                dummy: true,
                bot: true,
                phoenixborn: 'aradel-summergaard',
                inPlay: ['anchornaut', 'hammer-knight'],
                dicepool: ['divine', 'divine', 'divine'],
                hand: ['rally-the-troops']
            }
        });

        this.aradelSummergaard.tokens.damage = 6;
        this.anchornaut.exhaust();
    });

    it('heals one wound for each ally it returns', function () {
        this.player1.endTurn();

        expect(this.rallyTheTroops.location).toBe('discard');
        const returned = [this.anchornaut, this.hammerKnight].filter((c) => c.location === 'hand');
        expect(this.aradelSummergaard.damage).toBe(6 - returned.length);
    });
});
