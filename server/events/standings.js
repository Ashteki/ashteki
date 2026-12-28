const crypto = require('crypto');

// for a win, a bye or a forfeit (docs/op_rules-version9.pdf). A loser has a point for each wound on
// the winner's Phoenixborn.
const WinnerBloodPoints = 25;

// The last tiebreaker: random, but the same each time, so that it is drawn once
const lot = (id) => crypto.createHash('sha256').update(String(id)).digest('hex');

/**
 * A tournament's standings, from the organised play rules: wins, then head to head where exactly two
 * players are tied, then the opponents' wins, the blood points earned, the fewest that the opponents
 * earned against the player, the most that the opponents earned in all, and at last by lot.
 * @param {{ id: string, username: string }[]} players
 * @param {{ players: string[], bye?: boolean, result?: object }[]} matches - those of the Swiss
 * rounds, with their players' ids. One without a result, or closed as `noresult`, doesn't count.
 * @returns {object[]} the players, the best first, with their wins, losses and bloodPoints
 */
function standingsOf(players, matches) {
    const rows = new Map(
        players.map(({ id, username }) => [
            id,
            {
                id,
                username,
                wins: 0,
                losses: 0,
                bloodPoints: 0,
                against: 0,
                opponents: [],
                beat: []
            }
        ])
    );

    for (const { players: ids, bye, result } of matches) {
        if (!result || result.type === 'noresult') {
            continue;
        }

        const pair = ids.map((id) => rows.get(id));
        const winner = bye ? pair[0] : pair.find(({ username }) => username === result.winner);
        winner.wins += 1;
        winner.bloodPoints += result.bloodPoints?.winner ?? WinnerBloodPoints;
        if (bye) {
            continue;
        }

        const loser = pair.find((row) => row !== winner);
        const lost = result.bloodPoints?.loser ?? 0;
        loser.losses += 1;
        loser.bloodPoints += lost;
        loser.against += result.bloodPoints?.winner ?? WinnerBloodPoints;
        winner.against += lost;
        winner.beat.push(loser.id);
        winner.opponents.push(loser);
        loser.opponents.push(winner);
    }

    const all = [...rows.values()];
    const sum = (row, field) => row.opponents.reduce((total, other) => total + other[field], 0);
    for (const row of all) {
        row.opponentWins = sum(row, 'wins');
        row.opponentBloodPoints = sum(row, 'bloodPoints');
        row.lot = lot(row.id);
    }

    const tiedOn = (wins) => all.filter((row) => row.wins === wins).length;
    const headToHead = (a, b) =>
        tiedOn(a.wins) === 2 ? b.beat.includes(a.id) - a.beat.includes(b.id) : 0;

    return all
        .sort(
            (a, b) =>
                b.wins - a.wins ||
                headToHead(a, b) ||
                b.opponentWins - a.opponentWins ||
                b.bloodPoints - a.bloodPoints ||
                a.against - b.against ||
                b.opponentBloodPoints - a.opponentBloodPoints ||
                (a.lot < b.lot ? -1 : 1)
        )
        .map(({ id, username, wins, losses, bloodPoints, opponentWins }) => ({
            id,
            username,
            wins,
            losses,
            bloodPoints,
            opponentWins
        }));
}

/**
 * The top cut's first pairs: the highest seed plays the lowest, and the first two can only meet in
 * the final
 * @param {string[]} seeds - the best first, a power of 2 of them
 */
function firstCutPairs(seeds) {
    let order = [0];
    while (order.length < seeds.length) {
        const last = order.length * 2 - 1;
        order = order.flatMap((seed) => [seed, last - seed]);
    }

    const pairs = [];
    for (let i = 0; i < order.length; i += 2) {
        pairs.push([seeds[order[i]], seeds[order[i + 1]]]);
    }

    return pairs;
}

// A cut round's pairs, from the winners of the one before in the order of its tables
function nextCutPairs(winners) {
    const pairs = [];
    for (let i = 0; i + 1 < winners.length; i += 2) {
        pairs.push([winners[i], winners[i + 1]]);
    }

    return pairs;
}

/**
 * The standings with those in the top cut first, by how far they got
 * @param {object[]} standings - from standingsOf
 * @param {string[]} seeds
 * @param {object[]} cutMatches - as standingsOf's matches
 */
function withCut(standings, seeds, cutMatches) {
    const wins = new Map(seeds.map((id) => [id, 0]));
    const names = new Map(standings.map(({ id, username }) => [username, id]));
    for (const { result } of cutMatches) {
        const id = names.get(result?.winner);
        if (wins.has(id)) {
            wins.set(id, wins.get(id) + 1);
        }
    }

    // the sort keeps the order of those who got equally far
    const inCut = standings
        .filter(({ id }) => wins.has(id))
        .sort((a, b) => wins.get(b.id) - wins.get(a.id))
        .map((row) => ({ ...row, cutWins: wins.get(row.id) }));
    return [...inCut, ...standings.filter(({ id }) => !wins.has(id))];
}

module.exports = { WinnerBloodPoints, firstCutPairs, nextCutPairs, standingsOf, withCut };
