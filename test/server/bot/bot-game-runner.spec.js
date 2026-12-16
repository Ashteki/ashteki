const BotGameRunner = require('../../../server/game/solo/BotGameRunner');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { loadPrecons } = require('../../../server/services/PreconDataLoader');

describe('Bot game runner', function () {
    beforeAll(function () {
        this.runner = new BotGameRunner({ cards: loadCards(), maxRounds: 30 });
        const precons = loadPrecons();
        this.deck = (name) => precons.find((d) => d.name === name);
    });

    it('plays a bot-vs-bot game between two precons to the end', function () {
        const result = this.runner.playGame(
            this.deck('The Scholar of Ruin'),
            this.deck("The Ocean's Guard")
        );

        expect(['won', 'round-limit']).toContain(result.outcome);
        expect(result.stalls).toEqual([]);
        expect(result.prompts).toBeGreaterThan(0);
        if (result.outcome === 'won') {
            expect(['bot1', 'bot2']).toContain(result.winner);
        }
    });

    it('lets the caller choose who goes first', function () {
        const result = this.runner.playGame(
            this.deck('The Iron Men'),
            this.deck('The Mist Guardian'),
            'first-player',
            { firstPlayer: 'bot2' }
        );

        expect(result.firstPlayer).toBe('bot2');
    });

    it('refuses a deck with a card it does not know', function () {
        const deck = Object.assign({}, this.deck('The Scholar of Ruin'), {
            cards: [{ id: 'no-such-card', count: 1 }]
        });
        expect(() => this.runner.expandDeck(deck)).toThrowError(/no-such-card/);
    });
});
