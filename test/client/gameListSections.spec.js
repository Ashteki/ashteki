describe('game list sections', function () {
    let getGameListSections;

    beforeAll(async function () {
        ({ getGameListSections } = await import('../../client/gameListSections.mjs'));
    });

    const game = (id, details = {}) => ({
        id,
        gameType: 'casual',
        started: false,
        players: { one: {} },
        createdAt: '2026-01-01T10:00:00.000Z',
        ...details
    });
    const twoPlayers = { one: {}, two: {} };
    const summary = (games) =>
        getGameListSections(games).map((s) => [s.gameType, s.waiting, s.games.map((g) => g.id)]);

    it('puts waiting games above all others, casual above ranked', function () {
        const games = [
            game('ranked-started', {
                gameType: 'competitive',
                started: true,
                players: twoPlayers
            }),
            game('casual-started', { started: true, players: twoPlayers }),
            game('ranked-waiting', { gameType: 'competitive' }),
            game('casual-waiting')
        ];

        expect(summary(games)).toEqual([
            ['casual', true, ['casual-waiting']],
            ['competitive', true, ['ranked-waiting']],
            ['casual', false, ['casual-started']],
            ['competitive', false, ['ranked-started']]
        ]);
    });

    it('does not count full, solo or started one-player games as waiting', function () {
        const games = [
            game('full', { players: twoPlayers }),
            game('solo', { solo: true }),
            game('left', { started: true })
        ];

        expect(summary(games)).toEqual([['casual', false, ['full', 'solo', 'left']]]);
    });

    it('puts the newest first whatever order the games arrive in', function () {
        const games = [
            game('middle', { createdAt: '2026-01-01T11:00:00.000Z' }),
            game('oldest'),
            game('newest', { createdAt: '2026-01-01T12:00:00.000Z' })
        ];

        expect(summary(games)).toEqual([['casual', true, ['newest', 'middle', 'oldest']]]);
        expect(games[0].id).toBe('middle');
    });

    it('has no sections without games', function () {
        expect(getGameListSections([])).toEqual([]);
    });
});
