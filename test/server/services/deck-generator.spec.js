const { loadCards } = require('../../../server/services/CardDataLoader');
const Carousel = require('../../../server/services/generator/carousel');
const DeckForge = require('../../../server/services/generator/deckForge');

const PlayerMagics = [
    'artifice',
    'astral',
    'ceremonial',
    'charm',
    'divine',
    'illusion',
    'natural',
    'sympathy',
    'time'
];

function diceTotal(deck) {
    return deck.dicepool.reduce((sum, d) => sum + d.count, 0);
}

describe('Random deck generator', function () {
    beforeAll(function () {
        this.cards = loadCards();
        this.pbs = new Carousel().getPBs();
    });

    describe('Carousel', function () {
        it('lists only Phoenixborn that are in the card data', function () {
            this.pbs.forEach((pb) => {
                const card = this.cards.find((c) => c.stub === pb.stub);
                expect(card && card.type).toBe('Phoenixborn', pb.stub);
            });
        });

        it('includes the Ascendancy Phoenixborn', function () {
            const stubs = this.pbs.map((pb) => pb.stub);
            expect(stubs).toContain('arren-frostpeak');
            expect(stubs).toContain('issa-brightmore');
            expect(stubs).toContain('tash-cantasita');
        });

        it('chooses three different player magics', function () {
            for (let i = 0; i < 50; i++) {
                const magics = new Carousel().getCarousel().dice.map((d) => d.magic);
                expect(magics.length).toBe(3);
                expect(magics.filter((m, j) => magics.indexOf(m) === j).length).toBe(3);
                magics.forEach((m) => expect(PlayerMagics).toContain(m));
            }
        });

        it('gives Coal Off every player magic', function () {
            const caro = new Carousel().getCoalOff();
            expect(caro.pb.stub).toBe('coal-roarkwin');
            expect(caro.dice.map((d) => d.magic).sort()).toEqual(PlayerMagics);
        });
    });

    describe('DeckForge', function () {
        it('builds a legal 30 card deck with 10 dice for every carousel Phoenixborn', function () {
            const forge = new DeckForge(this.cards);
            this.pbs.forEach((pb) => {
                const dice = [{ magic: 'astral' }, { magic: 'artifice' }, { magic: 'natural' }];
                const deck = forge.createDeck(pb.stub, dice);
                const cardCount = deck.cards.reduce((sum, c) => sum + c.count, 0);

                expect(cardCount).toBe(30, pb.stub);
                expect(diceTotal(deck)).toBe(10, pb.stub);
                deck.cards.forEach((c) =>
                    (c.card.dice || []).forEach((d) =>
                        expect(['basic', 'astral', 'artifice', 'natural']).toContain(d)
                    )
                );
            });
        });

        it('uses astral and artifice cards when given those magics', function () {
            const forge = new DeckForge(this.cards);
            const deck = forge.createDeck('issa-brightmore', [
                { magic: 'astral' },
                { magic: 'artifice' }
            ]);
            const magicCards = deck.cards.filter(
                (c) => c.card.dice && c.card.dice.some((d) => d === 'astral' || d === 'artifice')
            );
            expect(magicCards.length).toBeGreaterThan(0);
        });

        it('builds a Coal Off deck with 10 dice', function () {
            const caro = new Carousel().getCoalOff();
            const deck = new DeckForge(this.cards).createDeck('coal-roarkwin', caro.dice, {
                maxCardCount: 1,
                noExtras: true
            });
            expect(diceTotal(deck)).toBe(10);
        });

        describe('dice counts', function () {
            beforeEach(function () {
                this.forge = new DeckForge(this.cards);
                this.cardWith = (magic) => ({ dice: [magic] });
            });

            it('splits the dice in proportion to the cards that use each magic', function () {
                const dice = [{ magic: 'astral' }, { magic: 'charm' }];
                const cards = [
                    ...Array(9).fill(this.cardWith('astral')),
                    ...Array(3).fill(this.cardWith('charm'))
                ];
                this.forge.setDiceCounts(dice, cards);
                // 7.5 and 2.5: one of them gets the spare die
                expect(dice[0].count + dice[1].count).toBe(10);
                expect(dice[0].count).toBeGreaterThanOrEqual(7);
                expect(dice[1].count).toBeGreaterThanOrEqual(2);
            });

            it('always adds up to 10 with all nine magics', function () {
                const dice = PlayerMagics.map((magic) => ({ magic }));
                const cards = PlayerMagics.map((m) => this.cardWith(m));
                this.forge.setDiceCounts(dice, cards);
                expect(dice.reduce((sum, d) => sum + d.count, 0)).toBe(10);
            });

            it('splits the dice evenly when no card uses the magics', function () {
                const dice = [{ magic: 'astral' }, { magic: 'artifice' }];
                this.forge.setDiceCounts(dice, [{ dice: ['basic'] }]);
                expect(dice.map((d) => d.count)).toEqual([5, 5]);
            });
        });
    });
});
