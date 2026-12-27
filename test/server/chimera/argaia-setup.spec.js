const { loadPrecons } = require('../../../server/services/PreconDataLoader');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { isRestricted } = require('../../../server/services/ReleaseDates');

describe('The End of Argaia', function () {
    describe('setup', function () {
        beforeEach(function () {
            this.setupTest({
                mode: 'chimera',
                allowSetup: true,
                player1: { phoenixborn: 'coal-roarkwin', inPlay: ['anchornaut'] },
                player2: {
                    dummy: true,
                    phoenixborn: 'end-of-argaia',
                    behaviour: 'argaia-behaviour',
                    ultimate: 'argaia-ultimate',
                    deck: [
                        'annihilation',
                        'annihilation',
                        'annihilation',
                        'annihilation',
                        'zenith',
                        'zenith',
                        'zenith'
                    ],
                    dicepool: ['rage', 'rage', 'rage', 'rage', 'rage']
                }
            });
        });

        it('starts with facedown aspects of blood 2, 1, 2, 2', function () {
            expect(this.player2.threatZone.map((c) => c.blood)).toEqual([2, 1, 2, 2]);
            expect(this.endOfArgaia.printedUltimate).toBe(3);
        });

        [
            ['S', 1, 35, [2, 1, 2, 2]],
            ['S', 2, 35, [2, 1, 2, 1, 2]],
            ['S', 3, 35, [2, 1, 2, 1, 2, 1]],
            ['H', 1, 40, [2, 1, 2, 1, 1]],
            ['H', 2, 40, [2, 1, 2, 1, 2, 1]],
            ['H', 3, 40, [2, 1, 2, 1, 2, 1, 1]]
        ].forEach(([level, stage, life, setup]) => {
            it(`level ${level}${stage} has life ${life} and threat ${setup.length}`, function () {
                this.endOfArgaia.level = level;
                this.endOfArgaia.stage = stage;
                expect(this.endOfArgaia.life).toBe(life);
                expect(this.endOfArgaia.setup).toEqual(setup);
                expect(this.endOfArgaia.threat).toBe(setup.length);
                expect(this.endOfArgaia.getImageStub()).toContain(
                    `/argaia/end-of-argaia-1p-${level === 'H' ? 'heroic' : 'standard'}-${stage}.jpg`
                );
            });
        });
    });

    describe('release', function () {
        const before = new Date('2026-12-31T23:59:59Z');
        const after = new Date('2027-01-01T00:00:00Z');

        it('has two precons of 18 aspects, released on 1 January 2027', function () {
            const decks = loadPrecons().filter((d) => d.phoenixborn[0].id === 'end-of-argaia');
            expect(decks.map((d) => d.precon_id)).toEqual([813, 814]);
            decks.forEach((deck) => {
                expect(deck.cards.reduce((sum, c) => sum + c.count, 0)).toBe(18);
                expect(deck.premium).toBe(true);
                expect(isRestricted(deck, before)).toBe(true);
                expect(isRestricted(deck, after)).toBe(false);
            });
        });

        it('has 17 cards, released on the same day, all with card code', function () {
            const cards = loadCards();
            const pack = Object.values(cards).filter(
                (c) => c.releaseDate === '2027-01-01' && c.deckType === 'chimera'
            );
            const code = require('../../../server/game/cards');
            expect(pack.length).toBe(17);
            pack.forEach((card) => {
                expect(isRestricted(card, before)).toBe(true);
                expect(isRestricted(card, after)).toBe(false);
                expect(code[card.stub]).withContext(card.stub).toBeDefined();
            });
        });
    });
});
