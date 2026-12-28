// how many times the search starts again from a new random pairing
const Restarts = 30;
// more than any difference in records can add up to
const RematchPenalty = 1e6;

const keyOf = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);

function shuffle(items, random) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return shuffled;
}

// Re-pairs any two pairs where that lowers the penalty, until none does
function improve(pairs, penalty) {
    let improved = true;
    while (improved) {
        improved = false;
        for (let i = 0; i < pairs.length; i++) {
            for (let j = i + 1; j < pairs.length; j++) {
                const [a, b] = pairs[i];
                const [c, d] = pairs[j];
                const now = penalty(a, b) + penalty(c, d);
                const crossed = penalty(a, c) + penalty(b, d);
                const swapped = penalty(a, d) + penalty(b, c);
                if (Math.min(crossed, swapped) < now) {
                    [pairs[i], pairs[j]] =
                        crossed <= swapped
                            ? [
                                  [a, c],
                                  [b, d]
                              ]
                            : [
                                  [a, d],
                                  [b, c]
                              ];
                    improved = true;
                }
            }
        }
    }

    return pairs;
}

// The best pairing found of an even number of players
function pairEven(players, met, random) {
    const penalty = (a, b) =>
        (a.wins - b.wins) ** 2 + (met.has(keyOf(a.id, b.id)) ? RematchPenalty : 0);
    let best;
    for (let i = 0; i < Restarts && best?.score !== 0; i++) {
        // those with the same record are together already, in a random order
        const order = shuffle(players, random).sort((a, b) => b.wins - a.wins);
        const pairs = [];
        for (let j = 0; j < order.length; j += 2) {
            pairs.push([order[j], order[j + 1]]);
        }

        improve(pairs, penalty);
        const score = pairs.reduce((total, [a, b]) => total + penalty(a, b), 0);
        if (!best || score < best.score) {
            best = { pairs, score };
        }
    }

    return best;
}

/**
 * Pairs a Swiss round: players with the same record, or as close as can be, who haven't met. With an
 * odd number the weakest player who hasn't had a bye gets one, or in the first round a random one.
 * @param {{ id: string, wins: number, hadBye?: boolean }[]} players - in the order of the standings
 * @param {string[][]} meetings - the pairs of ids who have been paired before
 * @param {() => number} [random] - for tests
 * @returns {string[][]} pairs of ids, the best records first. A bye is an id alone, at the end.
 */
function pairSwiss(players, meetings, random = Math.random) {
    const met = new Set(meetings.map(([a, b]) => keyOf(a, b)));
    let best;
    if (players.length % 2) {
        const isFirst = !meetings.length && players.every(({ wins }) => !wins);
        const weakestFirst = isFirst ? shuffle(players, random) : [...players].reverse();
        const without = weakestFirst.filter(({ hadBye }) => !hadBye);
        // the next one up when the rest can't be paired without a rematch
        for (const bye of without.length ? without : weakestFirst) {
            const rest = players.filter((player) => player !== bye);
            const found = { bye, ...pairEven(rest, met, random) };
            if (!best || found.score < best.score - RematchPenalty / 2) {
                best = found;
            }

            if (best.score < RematchPenalty) {
                break;
            }
        }
    } else {
        best = pairEven(players, met, random);
    }

    const pairs = best.pairs
        .sort(([a, b], [c, d]) => Math.max(c.wins, d.wins) - Math.max(a.wins, b.wins))
        .map(([a, b]) => [a.id, b.id]);
    return best.bye ? [...pairs, [best.bye.id]] : pairs;
}

module.exports = { pairSwiss };
