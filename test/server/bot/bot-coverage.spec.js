const BotActionScorer = require('../../../server/game/solo/BotActionScorer');
const BotCoverage = require('../../../server/game/solo/BotCoverage');

describe('Bot scorer coverage', function () {
    beforeEach(function () {
        this.setupTest({
            mode: 'bot',
            allowSetup: true,
            player1: {
                phoenixborn: 'aradel-summergaard',
                inPlay: ['iron-worker'],
                dicepool: ['natural', 'natural', 'charm', 'charm'],
                spellboard: []
            },
            player2: {
                dummy: true,
                bot: true,
                // without thenSteps, so Blood Chains' 'then' step is left out
                botProfile: 'thenFlat',
                phoenixborn: 'xander-heartsblood',
                inPlay: ['anchornaut'],
                spellboard: [],
                hand: ['molten-gold', 'hammer-knight', 'blood-chains'],
                dicepool: [
                    'natural',
                    'natural',
                    'ceremonial',
                    'ceremonial',
                    'divine',
                    'divine',
                    'charm',
                    'charm'
                ]
            }
        });
        this.bot = this.player2.player;
        this.scorer = new BotActionScorer(this.bot);
        this.score = (card) =>
            this.scorer.score(this.bot.getAllActions().find((a) => a.card === card));
        this.entry = (summary, name) => summary.cards.find((c) => c.card === name);
    });

    afterEach(function () {
        BotCoverage.stop();
    });

    it('records nothing unless started', function () {
        this.score(this.moltenGold);
        expect(BotCoverage.isActive()).toBe(false);
        expect(BotCoverage.stop()).toBeNull();
    });

    it('records each scoring by card, kind and outcome', function () {
        BotCoverage.start();
        this.score(this.moltenGold);
        this.score(this.moltenGold);
        this.score(this.hammerKnight);
        // its first step destroys the bot's own unit to pay for a 'then' step it cannot read
        this.score(this.bloodChains);

        const summary = BotCoverage.stop().summary(['molten-gold', 'hammer-knight', 'fester']);
        const gold = this.entry(summary, 'Molten Gold');
        expect(gold.kind).toBe('ability');
        expect(gold.scored).toBe(2);
        expect(gold.usual).toBe('read');
        expect(this.entry(summary, 'Hammer Knight').kind).toBe('ally');

        const chains = this.entry(summary, 'Blood Chains');
        expect(chains.usual).toBe('unread');
        expect(Object.keys(chains.gaps)).toContain('then step left out');
        // the worst read first
        expect(summary.cards[0].card).toBe('Blood Chains');
        expect(summary.gaps.map((g) => g.gap)).toContain('then step left out');
        expect(summary.neverScored).toEqual(['fester']);
    });

    it('gives the outcome at least half the scorings reach', function () {
        const coverage = new BotCoverage();
        const card = { name: 'Test', id: 'test' };
        coverage.add({ card, kind: 'ability', outcome: 'read' });
        coverage.add({ card, kind: 'ability', outcome: 'read' });
        coverage.add({ card, kind: 'ability', outcome: 'partly', gaps: ['x'] });
        coverage.add({ card, kind: 'ability', outcome: 'unread', gaps: ['x'] });
        const entry = coverage.summary().cards[0];
        expect(entry.usual).toBe('partly');
        expect(entry.gaps).toEqual({ x: 2 });
    });
});
