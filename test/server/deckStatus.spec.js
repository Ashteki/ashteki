const deckStatus = require('../../server/deckStatus');
const { loadCards } = require('../../server/services/CardDataLoader');
const { loadPrecons } = require('../../server/services/PreconDataLoader');

describe('deckStatus', function () {
    beforeAll(function () {
        this.cards = Object.fromEntries(loadCards().map((card) => [card.stub, card]));
        this.precon = (mode) => structuredClone(loadPrecons().find((deck) => deck.mode === mode));
    });

    it('passes a player precon and a chimera precon', function () {
        expect(deckStatus(this.precon(undefined), this.cards).legalToPlay).toBe(true);
        expect(deckStatus(this.precon('chimera'), this.cards).legalToPlay).toBe(true);
    });

    for (const stub of ['rampage', 'godshield']) {
        it(`fails a player deck with ${stub}, a chimera or Dragonborn card`, function () {
            const deck = this.precon(undefined);
            const replaced = deck.cards.findIndex((c) => !this.cards[c.id].conjurations?.length);
            deck.cards[replaced].id = stub;
            const status = deckStatus(deck, this.cards);

            expect(status.basicRules).toBe(true);
            expect(status.playerCards).toBe(false);
            expect(status.legalToPlay).toBe(false);
        });
    }

    it('finds only player cards in every player precon', function () {
        for (const deck of loadPrecons().filter((d) => !d.mode)) {
            expect(deckStatus(structuredClone(deck), this.cards).playerCards)
                .withContext(deck.name)
                .toBe(true);
        }
    });
});
