describe('cardSizes', function () {
    let CARD_SIZES,
        boardHeightNeeded,
        boardWidthNeeded,
        chooseCardSize,
        homeRows,
        spellboardSlots,
        spellboardWidth,
        upgradeOffset,
        upgradeStack;

    const size = (name) => CARD_SIZES.find((s) => s.name === name);
    const units = (...upgradeCounts) =>
        upgradeCounts.map((count) => ({ upgrades: new Array(count).fill({}) }));

    beforeAll(async function () {
        ({
            CARD_SIZES,
            boardHeightNeeded,
            boardWidthNeeded,
            chooseCardSize,
            homeRows,
            spellboardSlots,
            spellboardWidth,
            upgradeOffset,
            upgradeStack
        } = await import('../../client/cardSizes.mjs'));
    });

    describe('homeRows', function () {
        const row = { padding: 8 };
        const dice = { height: 36 };

        it('has two rows each side in the full layout', function () {
            expect(homeRows({ compact: false }, 'normal')).toEqual([row, row, row, row]);
        });

        it('has only the Phoenixborn row for the opponent in the compact layout', function () {
            expect(homeRows({ compact: true }, 'large')).toEqual([row, row, row]);
        });

        it("gives the opponent's dice a row at normal size in the compact layout", function () {
            expect(homeRows({ compact: true }, 'normal')).toEqual([row, dice, row, row]);
            expect(homeRows({ compact: false }, 'normal')).toEqual([row, row, row, row]);
        });

        it("gives only the opponent's dice a row at small size", function () {
            expect(homeRows({ compact: true }, 'small')).toEqual([row, dice, row, row]);
            expect(homeRows({ compact: false }, 'small')).toEqual([row, row, dice, row, row]);
        });

        it('shows a spectator no hand row in the compact layout', function () {
            expect(homeRows({ compact: true, spectating: true }, 'large')).toEqual([row, row]);
            expect(homeRows({ compact: true, spectating: true }, 'normal')).toEqual([
                row,
                dice,
                row,
                dice
            ]);
            expect(homeRows({ compact: true, spectating: true }, 'small')).toEqual([
                row,
                dice,
                row,
                dice
            ]);
        });

        it('has the Chimera row for a Chimera opponent', function () {
            expect(homeRows({ chimera: true, compact: true }, 'small')[0]).toEqual({
                padding: 4
            });
        });
    });

    describe('boardHeightNeeded', function () {
        // Measured: rows of cards are 8px taller than the cards, rows of dice 36px, and
        // battlefields 25px taller than the cards.
        it('adds the home rows and both battlefields, with one alteration each', function () {
            const compact = { compact: true };
            expect(boardHeightNeeded(size('large'), compact, [0, 0])).toBeCloseTo(
                3 * 135.4 + 2 * 152.4 + 2 + 2 * 21
            );
            expect(boardHeightNeeded(size('normal'), compact, [0, 0])).toBeCloseTo(
                3 * 99 + 36 + 2 * 116 + 2 + 2 * 15
            );
            expect(boardHeightNeeded(size('large'), {}, [0, 0])).toBeCloseTo(
                4 * 135.4 + 2 * 152.4 + 2 + 2 * 21
            );
        });

        it("adds the opponent's row of dice at small size", function () {
            expect(boardHeightNeeded(size('small'), { compact: true }, [0, 0])).toBeCloseTo(
                3 * 62.6 + 36 + 2 * 79.6 + 2 + 2 * 15
            );
        });

        it('adds the tallest alteration stack on each battlefield', function () {
            const compact = { compact: true };
            const plain = boardHeightNeeded(size('x-large'), compact, [0, 0]);
            expect(boardHeightNeeded(size('x-large'), compact, [1, 1])).toBe(plain);
            expect(boardHeightNeeded(size('x-large'), compact, [3, 2])).toBe(plain + 3 * 30);
        });
    });

    describe('spellboardSlots', function () {
        const spells = (...slots) => slots.map((cardSlot) => ({ cardSlot }));

        it('counts a slot for each different spell and the other copies', function () {
            expect(spellboardSlots([])).toEqual({ slots: 0, copies: 0 });
            expect(spellboardSlots(spells('a', 'b', 'a', 'c', 'a'))).toEqual({
                slots: 3,
                copies: 2
            });
        });
    });

    describe('boardWidthNeeded', function () {
        const compact = { compact: true };

        it('gives each slot a card width and each other copy a strip', function () {
            // At normal size a slot is 65 + 5px, and a copy shows 18 + 5px.
            expect(spellboardWidth(size('normal'), { slots: 2, copies: 2 })).toBeCloseTo(
                2 * 70 + 2 * 23
            );
        });

        it('is the widest row with a full hand when the spellboards are short', function () {
            expect(boardWidthNeeded(size('normal'), compact, {})).toBe(497);
        });

        it('is the Phoenixborn row when spells make it wider', function () {
            // The player's row is 168px with an empty spellboard.
            expect(
                boardWidthNeeded(size('normal'), compact, { bottom: { slots: 5, copies: 0 } })
            ).toBe(168 + 5 * 70 + 1);
            // The opponent's has their dice in it at large size.
            expect(boardWidthNeeded(size('large'), compact, { top: { slots: 3, copies: 0 } })).toBe(
                468 + 3 * 96 + 1
            );
        });

        it("gives the player's own rows the full widths when their piles are on the board", function () {
            const ownPiles = { chimera: true, compact: true, ownPilesOnBoard: true };
            expect(boardWidthNeeded(size('normal'), ownPiles, {})).toBe(572);
            expect(
                boardWidthNeeded(size('normal'), ownPiles, { bottom: { slots: 5, copies: 0 } })
            ).toBe(243 + 5 * 70 + 1);
        });

        it('ignores ownPilesOnBoard for a spectator', function () {
            expect(
                boardWidthNeeded(
                    size('normal'),
                    { ...compact, ownPilesOnBoard: true, spectating: true },
                    {}
                )
            ).toBe(497);
        });

        it("ignores a Chimera's spells", function () {
            expect(
                boardWidthNeeded(
                    size('large'),
                    { chimera: true, compact: true },
                    { top: { slots: 3, copies: 0 } }
                )
            ).toBe(661);
        });
    });

    describe('chooseCardSize', function () {
        const choose = (options) =>
            chooseCardSize({
                layout: { compact: true },
                upgradeStacks: [0, 0],
                current: 'normal',
                ...options
            });

        it('picks the largest size that fits', function () {
            // The compact board needs 755px at large and 1046px at x-large.
            expect(choose({ width: 2080, height: 826 })).toBe('large');
            expect(choose({ width: 2080, height: 1100 })).toBe('x-large');
        });

        it('needs more room for the full layout', function () {
            expect(choose({ width: 2080, height: 826, layout: {} })).toBe('normal');
        });

        it('is limited by the board width', function () {
            expect(choose({ width: 880, height: 1100 })).toBe('large');
            expect(choose({ width: 650, height: 1100 })).toBe('normal');
            expect(choose({ width: 490, height: 1100 })).toBe('small');
        });

        it('allows a narrower board in compact layout', function () {
            // The full layout's widest row at normal is the opponent's, with their hand in it.
            expect(choose({ width: 540, height: 1100 })).toBe('normal');
            expect(choose({ width: 540, height: 1100, layout: {} })).toBe('small');
        });

        it('shrinks when a spellboard fills up', function () {
            expect(choose({ width: 740, height: 1100 })).toBe('large');
            expect(
                choose({ width: 740, height: 1100, spellboards: { top: { slots: 3, copies: 0 } } })
            ).toBe('normal');
        });

        it('is small when nothing fits', function () {
            expect(choose({ width: 2080, height: 300 })).toBe('small');
        });

        it('shrinks when alterations make a battlefield too tall', function () {
            expect(choose({ width: 2080, height: 780, current: 'large' })).toBe('large');
            expect(
                choose({ width: 2080, height: 780, current: 'large', upgradeStacks: [0, 3] })
            ).toBe('normal');
        });

        it('only grows with room to spare', function () {
            // Large needs 755px.
            expect(choose({ width: 2080, height: 770, current: 'normal' })).toBe('normal');
            expect(choose({ width: 2080, height: 770, current: 'large' })).toBe('large');
            expect(choose({ width: 2080, height: 779, current: 'normal' })).toBe('large');
        });

        it('grows as soon as the board is wide enough', function () {
            // The widest compact row at normal is 566px, or 496px with the hand squeezed.
            expect(choose({ width: 496.5, height: 1100, current: 'small' })).toBe('small');
            expect(choose({ width: 497, height: 1100, current: 'small' })).toBe('normal');
        });
    });

    describe('upgradeStack', function () {
        it('is the most alterations on one unit', function () {
            expect(upgradeStack(units(0, 2, 1))).toBe(2);
            expect(upgradeStack([{}])).toBe(0);
            expect(upgradeStack([])).toBe(0);
            expect(upgradeStack(undefined)).toBe(0);
        });
    });

    describe('upgradeOffset', function () {
        it('matches the styles for each size', function () {
            expect(['small', 'normal', 'large', 'x-large'].map(upgradeOffset)).toEqual([
                15, 15, 21, 30
            ]);
        });

        it('treats an unknown size as normal', function () {
            expect(upgradeOffset(undefined)).toBe(15);
        });
    });
});
