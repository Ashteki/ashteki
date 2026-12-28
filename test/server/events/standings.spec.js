const {
    firstCutPairs,
    nextCutPairs,
    standingsOf,
    withCut
} = require('../../../server/events/standings');

const players = (names) => [...names].map((name) => ({ id: name, username: name }));
// a match won by the first, with the second's blood points
const won = (winner, loser, points = 0) => ({
    players: [loser, winner],
    result: { type: 'played', winner, bloodPoints: { winner: 25, loser: points } }
});
const bye = (name) => ({ players: [name], bye: true, result: { type: 'bye', winner: name } });
const order = (names, matches) =>
    standingsOf(players(names), matches)
        .map(({ id }) => id)
        .join('');

describe('tournament standings', function () {
    it('count wins, losses and blood points, and a bye as a win', function () {
        const [first, second, third] = standingsOf(players('abc'), [
            won('a', 'b', 12),
            bye('c'),
            won('a', 'c', 3)
        ]);

        expect(first).toEqual(
            jasmine.objectContaining({ id: 'a', wins: 2, losses: 0, bloodPoints: 50 })
        );
        expect(second).toEqual(
            jasmine.objectContaining({ id: 'c', wins: 1, losses: 1, bloodPoints: 28 })
        );
        expect(third).toEqual(
            jasmine.objectContaining({ id: 'b', wins: 0, losses: 1, bloodPoints: 12 })
        );
    });

    it('leave out a match without a result', function () {
        const matches = [
            { players: ['a', 'b'] },
            { players: ['a', 'b'], result: { type: 'noresult' } }
        ];
        for (const row of standingsOf(players('ab'), matches)) {
            expect([row.wins, row.losses, row.bloodPoints]).toEqual([0, 0, 0]);
        }
    });

    it('put the winner of their match first when two are tied', function () {
        // b has beaten a, who has more of everything else
        const matches = [won('b', 'a', 20), won('a', 'c', 0), won('d', 'c'), won('d', 'e')];
        expect(order('abcde', matches)).toMatch(/^dba/);
    });

    it('do not go by who won when three are tied', function () {
        // a beat b, but b's opponents have more wins
        const matches = [won('a', 'b'), won('b', 'c'), won('c', 'x'), won('y', 'b'), won('y', 'z')];
        expect(order('abcxyz', matches)).toMatch(/^yba?c?/);
    });

    it("go by the opponents' wins, then blood points earned", function () {
        // a and b haven't met; a's opponent has won one
        expect(
            order('abcde', [won('a', 'c'), won('c', 'e'), won('b', 'd'), won('c', 'd')])
        ).toMatch(/^cab/);
        // the same strength, but d earned more
        expect(order('abcd', [won('a', 'c', 2), won('b', 'd', 9)])).toMatch(/^..dc$/);
    });

    it('go by the fewest blood points given away', function () {
        expect(order('abcd', [won('a', 'c', 9), won('b', 'd', 2)])).toMatch(/^ba/);
    });

    it('settle the rest by lot, the same way each time', function () {
        const names = 'abcdefgh';
        const reversed = [...names].reverse().join('');
        expect(order(names, [])).toBe(order(reversed, []));
        expect(order(names, [])).not.toBe(names);
    });
});

describe('the top cut', function () {
    it('pairs the first with the last, who can only meet the second in the final', function () {
        expect(firstCutPairs(['1', '2', '3', '4'])).toEqual([
            ['1', '4'],
            ['2', '3']
        ]);
        expect(firstCutPairs([...'12345678'])).toEqual([
            ['1', '8'],
            ['4', '5'],
            ['2', '7'],
            ['3', '6']
        ]);
        expect(nextCutPairs(['1', '4', '2', '3'])).toEqual([
            ['1', '4'],
            ['2', '3']
        ]);
    });

    it('comes first in the standings, by how far each player got', function () {
        const standings = [...'12345'].map((id) => ({ id, username: id }));
        const cut = [won('4', '1'), won('2', '3'), won('4', '2')];
        const placed = withCut(standings, ['1', '2', '3', '4'], cut);

        expect(placed.map(({ id }) => id).join('')).toBe('42135');
    });
});
