// Working out what to show of a tournament's rounds. Dependency-free so test/client can load it.

// How many Swiss rounds the organised play rules have for so many players
export function suggestedRounds(players) {
    if (players <= 2) {
        return 1;
    }

    return [4, 8, 16, 32].filter((most) => players > most).length + 2;
}

// How many players a tournament began with, or has now if that is more. Its number of rounds goes by
// this, so that it stays the same as players drop out.
export const startingPlayers = (rounds, playing) =>
    Math.max(
        playing,
        rounds.length ? rounds[0].matches.flatMap(({ players }) => players).length : 0
    );

/**
 * Who won a finished tournament: the first in its standings, or with a top cut whoever won its final
 * @returns {string | undefined} none if the final wasn't played, or nothing was
 */
export function winnerOf({ status }, standings, cutSize) {
    const [first] = standings;
    if (status !== 'finished' || !first) {
        return undefined;
    }

    const isWinner = cutSize ? 2 ** first.cutWins === cutSize : first.wins > 0;
    return isWinner ? first.username : undefined;
}

// The sizes of top cut that so many players allow
export const cutSizes = (players) => [4, 8].filter((size) => players >= size);

/**
 * What an organiser can do next: 'close' the open round, pair the next one ('swiss', where a top cut
 * can be paired instead, or 'cut' once it has begun), or 'done' after the final
 */
export function nextStep(rounds) {
    const last = rounds.at(-1);
    if (!last) {
        return 'swiss';
    }

    if (!last.closedAt) {
        return 'close';
    }

    if (last.stage === 'cut') {
        return last.matches.length === 1 ? 'done' : 'cut';
    }

    return 'swiss';
}

// Pairs of names with two of them in each other's place
export function swapPlayers(pairs, a, b) {
    return pairs.map((pair) => pair.map((name) => (name === a ? b : name === b ? a : name)));
}

export function haveMet(met, pair) {
    return (
        pair.length === 2 &&
        met.some((other) => other.length === 2 && pair.every((name) => other.includes(name)))
    );
}

const cutNames = { 1: 'Final', 2: 'Semi-finals', 4: 'Quarter-finals' };

export function roundName({ number, stage, matches }) {
    return stage === 'cut' ? cutNames[matches.length] || 'Top cut' : `Round ${number}`;
}

// How a match ended, apart from who won
export function resultText({ bye, result }, isOpen) {
    if (bye) {
        return 'Bye';
    }

    if (!result) {
        return isOpen ? 'To play' : 'No result';
    }

    if (result.type === 'noresult') {
        return 'No result';
    }

    if (result.type === 'forfeit') {
        return 'By forfeit';
    }

    const { winner, loser } = result.bloodPoints || {};
    return Number.isInteger(loser) ? `${winner} – ${loser}` : 'Played';
}
