describe('cardSizes', function () {
    let CARD_SIZES, boardHeightNeeded, chooseCardSize, homeRows, upgradeOffset, upgradeStack;

    const size = (name) => CARD_SIZES.find((s) => s.name === name);
    const units = (...upgradeCounts) =>
        upgradeCounts.map((count) => ({ upgrades: new Array(count).fill({}) }));

    beforeAll(async function () {
        ({ CARD_SIZES, boardHeightNeeded, chooseCardSize, homeRows, upgradeOffset, upgradeStack } =
            await import('../../client/cardSizes.mjs'));
    });

    describe('homeRows', function () {
        it('has two rows each side in the full layout', function () {
            expect(homeRows({ compact: false })).toEqual([
                { padding: 8, minHeight: 0 },
                { padding: 8, minHeight: 0 },
                { padding: 8, minHeight: 0 },
                { padding: 8, minHeight: 0 }
            ]);
        });

        it('has one opponent row, with their dice, in the compact layout', function () {
            expect(homeRows({ compact: true })).toEqual([
                { padding: 8, minHeight: 91 },
                { padding: 8, minHeight: 0 },
                { padding: 8, minHeight: 0 }
            ]);
        });

        it('shows a spectator one row for each player in the compact layout', function () {
            expect(homeRows({ compact: true, spectating: true })).toEqual([
                { padding: 8, minHeight: 91 },
                { padding: 8, minHeight: 91 }
            ]);
        });

        it('has the Chimera row for a Chimera opponent', function () {
            expect(homeRows({ chimera: true, compact: true })[0]).toEqual({
                padding: 4,
                minHeight: 91
            });
        });
    });

    describe('boardHeightNeeded', function () {
        // Measured: home rows of 99px (normal) and 135.4px (large), battlefields of card + 25px.
        it('adds the home rows and both battlefields, with one alteration each', function () {
            const rows = homeRows({ compact: true });
            expect(boardHeightNeeded(size('normal'), rows, [0, 0])).toBeCloseTo(
                3 * 99 + 2 * 116 + 2 + 2 * 15
            );
            expect(boardHeightNeeded(size('large'), homeRows({}), [0, 0])).toBeCloseTo(
                4 * 135.4 + 2 * 152.4 + 2 + 2 * 21
            );
        });

        it('keeps a row with dice at least as tall as the dice box', function () {
            const rows = homeRows({ compact: true });
            expect(boardHeightNeeded(size('small'), rows, [0, 0])).toBeCloseTo(
                99 + 2 * 62.6 + 2 * 79.6 + 2 + 2 * 15
            );
        });

        it('adds the tallest alteration stack on each battlefield', function () {
            const rows = homeRows({ compact: true });
            const plain = boardHeightNeeded(size('x-large'), rows, [0, 0]);
            expect(boardHeightNeeded(size('x-large'), rows, [1, 1])).toBe(plain);
            expect(boardHeightNeeded(size('x-large'), rows, [3, 2])).toBe(plain + 3 * 30);
        });
    });

    describe('chooseCardSize', function () {
        const choose = (options) =>
            chooseCardSize({
                rows: homeRows({ compact: true }),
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
            expect(choose({ width: 2080, height: 826, rows: homeRows({}) })).toBe('normal');
        });

        it('is limited by the board width', function () {
            expect(choose({ width: 880, height: 1100 })).toBe('normal');
            expect(choose({ width: 600, height: 1100 })).toBe('small');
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
