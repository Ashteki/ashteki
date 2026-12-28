/**
 * The leagues, and which games belong to them. A league game's record, decks and replay are
 * kept for good (docs/tournaments-plan.md).
 */
const Leagues = {
    phx: {
        name: 'Phoenix League',
        yearly: true, // its standings start again each calendar year
        ranked: true,
        clock: { useGameTimeLimit: true, gameTimeLimit: 30, clockType: 'chess' }
    },
    ffl: { name: 'First Five League', ranked: false }
};

// players whose league games have no clock
const clockExempt = ['shadowfire'];

const sameName = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Whether the user is one of a pairing's players: by the Ashteki names linked to its Discord names
 * (EventService.pairingOf), or by a Discord name that is the same as their username
 */
function isInPairing(pairing, username) {
    return [pairing.player1, pairing.player2, pairing.ashtekiP1, pairing.ashtekiP2].some((name) =>
        sameName(name, username)
    );
}

/**
 * The settings of a league game, for a new PendingGame
 * @param {string} tag - the league, phx or ffl
 * @param {object} pairing - with its players' names linked
 */
function leagueGameDetails(tag, pairing) {
    const { id, player1, player2, ashtekiP1, ashtekiP2, reserved } = pairing;
    const league = Leagues[tag];
    const noClock = clockExempt.some((name) => isInPairing(pairing, name));

    return {
        name: `${league.name}: ${ashtekiP1 || player1} vs ${ashtekiP2 || player2}`,
        label: tag.toUpperCase(),
        allowSpectators: true,
        newGameType: 'league',
        gameFormat: 'constructed',
        ranked: league.ranked,
        saveReplay: true,
        useGameTimeLimit: false,
        ...(noClock ? {} : league.clock),
        pairing: { id, player1, player2, ashtekiP1, ashtekiP2, reserved: !!reserved },
        league: tag
    };
}

/**
 * The settings of a tournament match's game, for a new PendingGame
 * @param {object} event - the tournament
 * @param {object} pairing - as leagueGameDetails
 * @param {string[]} decked - the players who submitted a deck, which they have to play
 */
function tournamentGameDetails(event, pairing, decked) {
    const { id, player1, player2, ashtekiP1, ashtekiP2 } = pairing;
    const { gameFormat, ranked, clockType, gameTimeLimit } = event.game;
    const hasClock = clockType !== 'none';

    return {
        name: `${event.name}: ${player1} vs ${player2}`,
        label: event.slug,
        allowSpectators: true,
        newGameType: 'pvp',
        gameFormat,
        ranked,
        saveReplay: true,
        useGameTimeLimit: hasClock,
        ...(hasClock && { gameTimeLimit, clockType }),
        pairing: {
            id,
            player1,
            player2,
            ashtekiP1,
            ashtekiP2,
            reserved: true,
            tournament: event.slug,
            decked
        }
    };
}

// The name of a game's winner, if it has one. Some old games have the winner's Phoenixborn instead.
function winnerOf(game) {
    if (!game.winner || game.players?.length !== 2) {
        return undefined;
    }

    const player =
        game.players.find(({ name }) => name === game.winner) ||
        game.players.find(({ deck }) => deck === game.winner);

    return player?.name;
}

// how long after a match was paired a game can have started and still be linked to it
const LinkableMs = 14 * 24 * 60 * 60 * 1000;

/**
 * The games that could be a match's, though they weren't started from it: its two players', with no
 * pairing of their own, started in the two weeks after it was paired
 * @param {object} pairing - from EventService.pairingOf
 * @param {Date} pairedAt
 * @param {object[]} records - games with the league's label
 */
function linkableGames(pairing, pairedAt, records) {
    if (pairing.bye || pairing.result) {
        return [];
    }

    const first = pairing.ashtekiP1 || pairing.player1;
    const second = pairing.ashtekiP2 || pairing.player2;

    return records.filter((record) => {
        const sinceMs = new Date(record.startedAt) - new Date(pairedAt);
        if (record.pairing?.id || !winnerOf(record) || sinceMs < 0 || sinceMs > LinkableMs) {
            return false;
        }

        const [a, b] = record.players.map(({ name }) => name);
        return (
            (sameName(a, first) && sameName(b, second)) ||
            (sameName(a, second) && sameName(b, first))
        );
    });
}

const labelPattern = new RegExp(`^(${Object.keys(Leagues).join('|')})$`, 'i');

/**
 * Whether a game (its record, or one not started yet) is a league's: one made from a pairing, or
 * labelled as one, as those from before pairings had ids are
 */
function isLeagueGame(game) {
    return !!game.pairing || labelPattern.test(game.label || '');
}

// The same as isLeagueGame, as a query of the games collection
const leagueGameQuery = { $or: [{ pairing: { $ne: null } }, { label: labelPattern }] };

// A deck's list without the card data the lobby adds to each entry
const entriesOf = (list) =>
    (list || []).map((entry) => {
        // eslint-disable-next-line no-unused-vars
        const { card, ...rest } = entry;
        return rest;
    });

// A deck to keep: its list, without its description, as that is the player's own
function deckList(deck) {
    return {
        name: deck.name,
        phoenixborn: entriesOf(deck.phoenixborn),
        cards: entriesOf(deck.cards),
        conjurations: entriesOf(deck.conjurations),
        dicepool: entriesOf(deck.dicepool)
    };
}

/**
 * The decks a game starts with, for its record: the players can edit or delete theirs afterwards.
 * @param {import('./pendinggame')} game
 */
function deckRecords(game) {
    return Object.values(game.getPlayers()).map(({ name, deck }) => ({
        player: name,
        deckid: deck._id,
        ...deckList(deck)
    }));
}

module.exports = {
    Leagues,
    LinkableMs,
    deckList,
    deckRecords,
    isInPairing,
    isLeagueGame,
    leagueGameDetails,
    leagueGameQuery,
    linkableGames,
    sameName,
    tournamentGameDetails,
    winnerOf
};
