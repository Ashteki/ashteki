// The sections of the lobby's game list, in the order shown. Dependency-free so test/client can load it.

const gameTypes = ['casual', 'competitive'];

export const isWaitingForOpponent = (game) =>
    !game.started && !game.solo && Object.keys(game.players).length < 2;

// Games waiting for an opponent come above all others, and casual ones above ranked, as a ranked
// game is nearly always by arrangement and the opponent will look for it. Newest first in each
// section; empty sections are left out.
export const getGameListSections = (games) => {
    const newestFirst = [...games].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return [true, false]
        .flatMap((waiting) =>
            gameTypes.map((gameType) => ({
                gameType,
                waiting,
                games: newestFirst.filter(
                    (game) => game.gameType === gameType && isWaitingForOpponent(game) === waiting
                )
            }))
        )
        .filter((section) => section.games.length > 0);
};
