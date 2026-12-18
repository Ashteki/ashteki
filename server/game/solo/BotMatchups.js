// Fixed matchups for measuring the bot with BotGameRunner: which decks play, from which seat,
// how often, and a summary of the results. Used by server/scripts/botGames.js.

/**
 * Finds a precon by name or precon_id.
 * @param {Object[]} decks - precon decks, as loadPrecons returns them
 * @param {string|number} ref - a deck name or precon_id
 */
function findDeck(decks, ref) {
    const deck = decks.find((d) => d.name === ref || String(d.precon_id) === String(ref));
    if (!deck) {
        throw new Error(`No precon deck named or numbered ${ref}`);
    }

    return deck;
}

/**
 * Every pair of different decks, each pair once.
 * @returns {Object[][]} pairs of decks
 */
function roundRobin(decks) {
    const pairs = [];
    for (let i = 0; i < decks.length; i++) {
        for (let j = i + 1; j < decks.length; j++) {
            pairs.push([decks[i], decks[j]]);
        }
    }

    return pairs;
}

/**
 * The games to play: each pair `repeat` times with each deck going first, so neither deck
 * gains from the seat.
 * @returns {{deck1: Object, deck2: Object, firstPlayer: 'bot1'}[]} bot1 plays deck1 and goes first
 */
function schedule(pairs, repeat = 1) {
    const games = [];
    for (const [a, b] of pairs) {
        for (let i = 0; i < repeat; i++) {
            games.push({ deck1: a, deck2: b, firstPlayer: 'bot1' });
            games.push({ deck1: b, deck2: a, firstPlayer: 'bot1' });
        }
    }

    return games;
}

/**
 * Tallies results by deck and by matchup. A game that did not finish counts as played, not won.
 * @param {Object[]} results - BotGameRunner results with a `decks` property: { bot1, bot2 } names
 */
function summarise(results) {
    const decks = new Map();
    const matchups = new Map();
    const tally = (map, key) => {
        if (!map.has(key)) {
            map.set(key, { played: 0, won: 0 });
        }

        return map.get(key);
    };

    for (const result of results) {
        const names = [result.decks.bot1, result.decks.bot2];
        const winner = result.winner ? result.decks[result.winner] : null;
        for (const name of names) {
            const deck = tally(decks, name);
            deck.played++;
            if (winner === name) {
                deck.won++;
            }
        }

        // the same key whichever seat each deck had
        const [first, second] = [...names].sort();
        const matchup = tally(matchups, `${first} vs ${second}`);
        matchup.played++;
        if (winner === first) {
            matchup.won++;
        }
    }

    return { decks, matchups };
}

/**
 * The close matchups of a run: those whose first-named deck won between `min` and `max` of the
 * games played, so the winner depends on play. A lopsided matchup goes to the stronger deck
 * whichever bot plays it, so its games cannot tell two profiles apart.
 * @param {Object} matchups - by 'A vs B' (names sorted), { played, won }: a summary's matchups
 * @returns {string[][]} the pairs of deck names, in the order given
 */
function closePairs(matchups, min = 0.2, max = 0.8) {
    return Object.entries(matchups)
        .filter(([, t]) => t.played > 0 && t.won >= min * t.played && t.won <= max * t.played)
        .map(([key]) => key.split(' vs '));
}

/**
 * A seeded replacement for Math.random (mulberry32), so a run can be repeated exactly.
 */
function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

module.exports = { findDeck, roundRobin, schedule, summarise, closePairs, seededRandom };
