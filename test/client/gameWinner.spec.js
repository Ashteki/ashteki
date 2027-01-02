describe('gameWinner', function () {
    let winnerIndex, winnerName;

    beforeAll(async function () {
        ({ winnerIndex, winnerName } = await import('../../client/gameWinner.mjs'));
    });

    const al = { name: 'al', deck: 'Aradel' };
    const bob = { name: 'bob', deck: 'Brennen' };

    it('finds the winner by name', function () {
        const game = { winner: 'bob', players: [al, bob] };
        expect(winnerIndex(game)).toBe(1);
        expect(winnerName(game)).toBe('bob');
    });

    it('finds the winner by deck', function () {
        const game = { winner: 'Brennen', players: [al, bob] };
        expect(winnerIndex(game)).toBe(1);
        expect(winnerName(game)).toBe('bob');
    });

    it('takes a record with only one player', function () {
        expect(winnerIndex({ winner: 'al', players: [al] })).toBe(0);
        expect(winnerIndex({ winner: 'bob', players: [al] })).toBe(-1);
        expect(winnerName({ winner: 'bob', players: [al] })).toBe('bob');
    });

    it('takes a game without a winner or players', function () {
        expect(winnerIndex({ players: [al, bob] })).toBe(-1);
        expect(winnerName({ players: [al, bob] })).toBeUndefined();
        expect(winnerName({ winner: 'al' })).toBe('al');
    });
});
