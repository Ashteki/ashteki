// "Play this deck" on a published or precon deck keeps the deck in the lobby state (playDeck) until the
// player is in a game that has not started, whether they create it or join it.

// The formats played with any deck, as in the deck picker (SelectDeckModal.jsx)
const soloFormats = ['standard', 'survival'];
const anyDeckFormats = ['constructed', 'hl2pvp', ...soloFormats];

// The precon groups (groupName) that can be played in other formats than those
const preconFormats = {
    ascendancy: [...anyDeckFormats, 'precon'],
    reborn: [...anyDeckFormats, 'precon'],
    pve: [...anyDeckFormats, 'precon'],
    // these can have more uniques than other formats allow
    onecollection: ['onecollection', ...soloFormats]
};

/**
 * What to do with the deck a player has chosen to play, given the game they are in:
 * - 'wait': keep it, as they aren't a player in a game that is still to start
 * - 'select': choose it in this game
 * - 'refuse': this game's format has its own decks
 * @param {object} [game] the lobby's current game
 * @param {string} [username]
 * @param {string} [preconGroup] the deck's groupName, if it is a precon
 * @returns {'wait' | 'select' | 'refuse'}
 */
export function playDeckAction(game, username, preconGroup) {
    if (!game || game.started || !username || !game.players?.[username]) {
        return 'wait';
    }

    const formats = preconFormats[preconGroup] || anyDeckFormats;
    return formats.includes(game.gameFormat) ? 'select' : 'refuse';
}
