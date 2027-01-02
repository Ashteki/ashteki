// Who won a game, from its record. A record's winner is a player's name, or in some records their
// deck, and a record can have only one player.

/**
 * @param {{ winner?: string, players?: { name: string, deck?: string }[] }} game
 * @returns {number} the winner's place in the game's players, or -1
 */
export function winnerIndex({ winner, players = [] }) {
    if (!winner) {
        return -1;
    }

    const byName = players.findIndex((player) => player?.name === winner);
    return byName >= 0 ? byName : players.findIndex((player) => player?.deck === winner);
}

/**
 * @param {object} game
 * @returns {string | undefined} the winner's name; as recorded when it is none of the players
 */
export function winnerName(game) {
    return game.players?.[winnerIndex(game)]?.name ?? game.winner;
}
