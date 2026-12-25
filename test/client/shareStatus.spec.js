describe('shareStatuses', function () {
    let shareStatuses;

    beforeAll(async function () {
        ({ shareStatuses } = await import('../../client/Components/Decks/shareStatus.mjs'));
    });

    it('says which snapshot is listed: the last published that is not withdrawn', function () {
        expect(
            shareStatuses([
                { shareId: 'a' },
                { shareId: 'b', published: '2026-03-01', withdrawn: '2026-03-02' },
                { shareId: 'c', published: '2026-01-01' },
                { shareId: 'd', published: '2026-02-01' }
            ])
        ).toEqual({ a: 'link', b: 'withdrawn', c: 'older', d: 'listed' });
    });

    it('lists none when all are withdrawn or link only', function () {
        expect(
            shareStatuses([{ shareId: 'a' }, { shareId: 'b', published: 'x', withdrawn: 'y' }])
        ).toEqual({ a: 'link', b: 'withdrawn' });
    });
});
