const { Leagues, sameName, winnerOf } = require('./leagueGames');
const { PlayableRounds } = require('./services/EventService');

/**
 * What a league's page shows, worked out from the rounds of its events (EventService) and its games
 */

const DayMs = 24 * 60 * 60 * 1000;

// the periods a league without seasons can be shown for, in months (0 is all of it)
const Periods = [3, 12, 0];

// how long after a year's end games of its last rounds are looked for
const LateGamesMs = 60 * DayMs;

const pairedAt = (round) => round.datePaired;
const yearOf = (date) => new Date(date).getUTCFullYear();

/**
 * Which part of a league to show, and when the games to look for started
 * @param {string} tag - phx or ffl
 * @param {object[]} rounds - all the league's rounds
 * @param {{ year?: string, months?: string }} query - an unknown choice gives the first one
 */
function choosePeriod(tag, rounds, query, now) {
    if (!Leagues[tag].yearly) {
        const months = query.months === undefined ? NaN : Number(query.months);
        const chosen = Periods.includes(months) ? months : Periods[0];
        const from = new Date(chosen ? now : 0);
        from.setUTCMonth(from.getUTCMonth() - chosen);

        return { months: chosen, periods: Periods, from, to: now };
    }

    const years = [...new Set(rounds.map((round) => yearOf(pairedAt(round))))].sort(
        (a, b) => b - a
    );
    const year = years.includes(Number(query.year))
        ? Number(query.year)
        : (years[0] ?? yearOf(now));

    return {
        year,
        years,
        from: new Date(Date.UTC(year, 0, 1)),
        to: new Date(Date.UTC(year + 1, 0, 1) + LateGamesMs)
    };
}

/**
 * A pairing's players, the first first. Those of its game are the ones who played; a pairing only
 * has Discord names, with a username where that is linked to one.
 */
function matchPlayers(pairing, game) {
    const paired = [
        { name: pairing.ashtekiP1 || pairing.player1, discordName: pairing.player1 },
        { name: pairing.ashtekiP2 || pairing.player2, discordName: pairing.player2 }
    ];
    if (!game) {
        return pairing.bye ? paired.slice(0, 1) : paired;
    }

    const [first, second] = game.players;
    const swapped = sameName(paired[0].name, second.name) || sameName(paired[1].name, first.name);

    return (swapped ? [second, first] : [first, second]).map(({ name, phoenixborn }) => ({
        name,
        phoenixborn
    }));
}

/**
 * Wins and games played. A pairing's games count once, as its first one decided it.
 */
function standingsOf(games) {
    const players = new Map();
    for (const game of games) {
        for (const { name } of game.players) {
            const player = players.get(name) || { name, played: 0, wins: 0 };
            player.played += 1;
            player.wins += name === game.winner ? 1 : 0;
            players.set(name, player);
        }
    }

    return [...players.values()].sort(
        (a, b) => b.wins - a.wins || a.played - b.played || a.name.localeCompare(b.name)
    );
}

/**
 * @param {string} tag - phx or ffl
 * @param {object[]} allRounds - all the league's rounds, from EventService.getLeagueRounds
 * @param {object[]} records - the league's games that have a winner, from the period's from to its to
 * @param {object} period - from choosePeriod
 */
function leaguePage(tag, allRounds, records, period) {
    const oldestFirst = [...allRounds].sort((a, b) => pairedAt(a) - pairedAt(b));
    const roundOf = new Map();
    const resultOf = new Map();
    for (const round of oldestFirst) {
        for (const { id, result } of round.pairings) {
            roundOf.set(id, round);
            resultOf.set(id, result);
        }
    }

    // the games in the order they finished, without a pairing's later ones
    const gameOf = new Map();
    const games = [];
    for (const record of [...records].sort((a, b) => a.finishedAt - b.finishedAt)) {
        const winner = winnerOf(record);
        const pairingId = record.pairing?.id;
        const deciding = resultOf.get(pairingId)?.gameId ?? record.gameId;
        if (!winner || gameOf.has(pairingId) || record.gameId !== deciding) {
            continue;
        }

        // a game belongs to the year its round was paired in
        const playedIn = roundOf.has(pairingId)
            ? pairedAt(roundOf.get(pairingId))
            : record.startedAt;
        if (period.year && yearOf(playedIn) !== period.year) {
            continue;
        }

        const game = {
            gameId: record.gameId,
            startedAt: record.startedAt,
            finishedAt: record.finishedAt,
            players: record.players.map(({ name, deck }) => ({ name, phoenixborn: deck })),
            winner,
            winReason: record.winReason,
            hasReplay: !!record.saveReplay,
            hasDecks: !!record.decks?.length
        };
        games.push(game);
        if (pairingId) {
            gameOf.set(pairingId, game);
        }
    }

    // a round paired again within a day, before any of it was played, was a mistake
    const used = oldestFirst.filter((round, i) => {
        const next = oldestFirst[i + 1];
        return (
            !next ||
            pairedAt(next) - pairedAt(round) > DayMs ||
            round.pairings.some(({ id }) => gameOf.has(id))
        );
    });
    const playable = oldestFirst.slice(-PlayableRounds);
    // a yearly league's rounds are numbered from 1 in each year
    const counts = {};
    const numbered = used.map((round) => {
        const year = period.year && yearOf(pairedAt(round));
        counts[year] = (counts[year] || 0) + 1;

        return { round, year, number: counts[year] };
    });

    const rounds = [];
    for (const { round, year, number } of numbered) {
        const matches = round.pairings.map((pairing) => {
            const game = gameOf.get(pairing.id);
            if (game) {
                game.round = number;
            }

            return {
                bye: pairing.bye,
                players: matchPlayers(pairing, game),
                gameId: game?.gameId
            };
        });
        if (period.year ? year === period.year : pairedAt(round) >= period.from) {
            rounds.push({
                number,
                pairedAt: pairedAt(round),
                playable: playable.includes(round),
                matches
            });
        }
    }

    const { year, years, months, periods } = period;
    const choice = { year, years, months, periods };

    return {
        event: { kind: 'league', tag, name: Leagues[tag].name, ...choice },
        rounds: rounds.reverse(),
        games: games.reverse(),
        standings: standingsOf(games)
    };
}

module.exports = { choosePeriod, leaguePage };
