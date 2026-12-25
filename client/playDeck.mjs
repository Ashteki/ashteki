// "Play this deck" on a published deck's page keeps the deck in the lobby state (playDeck) until the
// player is in a game that has not started, whether they create it or join it.

// The formats played with any deck, as in the deck picker (SelectDeckModal.jsx)
const anyDeckFormats = ['constructed', 'hl2pvp', 'standard', 'survival'];

/**
 * What to do with the deck a player has chosen to play, given the game they are in:
 * - 'wait': keep it, as they aren't a player in a game that is still to start
 * - 'select': choose it in this game
 * - 'refuse': this game's format has its own decks
 * @param {object} [game] the lobby's current game
 * @param {string} [username]
 * @returns {'wait' | 'select' | 'refuse'}
 */
export function playDeckAction(game, username) {
    if (!game || game.started || !username || !game.players?.[username]) {
        return 'wait';
    }

    return anyDeckFormats.includes(game.gameFormat) ? 'select' : 'refuse';
}
