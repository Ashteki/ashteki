const { Leagues, linkableGames, sameName, winnerOf } = require('./leagueGames');
const { PlayableRounds } = require('./services/EventService');

/**
 * What a league's page shows, worked out from the rounds of its events (EventService) and its games
 */

const DayMs = 24 * 60 * 60 * 1000;

// the periods a league without seasons can be shown for: this calendar month, the last one, or the
// last so many months (0 is all of it)
const Periods = ['this', 'last', 3, 12, 0];
const DefaultPeriod = 'this';

// how long after a year's end games of its last rounds are looked for
const LateGamesMs = 60 * DayMs;

const pairedAt = (round) => round.datePaired;
const yearOf = (date) => new Date(date).getUTCFullYear();

/**
 * Which part of a league to show, and when the games to look for started
 * @param {string} tag - phx or ffl
 * @param {object[]} rounds - all the league's rounds
 * @param {{ year?: string, months?: string }} query - an unknown choice gives the default one
 * @returns {object} the choice, with from and to for the games to look for. A period that is over
 * also has an end: the games after it are only there for the matches of the period's rounds.
 */
function choosePeriod(tag, rounds, query, now) {
    if (!Leagues[tag].yearly) {
        const chosen = Periods.find((period) => String(period) === query.months) ?? DefaultPeriod;
        const choice = { months: chosen, periods: Periods, to: now };
        const startOfMonth = (offset) =>
            new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
        if (chosen === 'this') {
            return { ...choice, from: startOfMonth(0) };
        }

        if (chosen === 'last') {
            return { ...choice, from: startOfMonth(-1), end: startOfMonth(0) };
        }

        const from = new Date(chosen ? now : 0);
        from.setUTCMonth(from.getUTCMonth() - chosen);

        return { ...choice, from };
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
// PHX's order is by wins. FFL rewards joining in, so its order is by games played, whoever won
function standingsOf(tag, games) {
    const players = new Map();
    for (const game of games) {
        for (const { name } of game.players) {
            const player = players.get(name) || { name, played: 0, wins: 0 };
            player.played += 1;
            player.wins += name === game.winner ? 1 : 0;
            players.set(name, player);
        }
    }

    const order =
        tag === 'ffl'
            ? (a, b) => b.played - a.played
            : (a, b) => b.wins - a.wins || a.played - b.played;

    return [...players.values()].sort((a, b) => order(a, b) || a.name.localeCompare(b.name));
}

// A game as the page has it, from its record
const pageGame = (record) => ({
    gameId: record.gameId,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt,
    players: record.players.map(({ name, deck }) => ({ name, phoenixborn: deck })),
    winner: winnerOf(record),
    winReason: record.winReason,
    hasReplay: !!record.saveReplay,
    hasDecks: !!record.decks?.length
});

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
        const pairingId = record.pairing?.id;
        const deciding = resultOf.get(pairingId)?.gameId ?? record.gameId;
        if (!winnerOf(record) || gameOf.has(pairingId) || record.gameId !== deciding) {
            continue;
        }

        // a game belongs to the year its round was paired in
        const playedIn = roundOf.has(pairingId)
            ? pairedAt(roundOf.get(pairingId))
            : record.startedAt;
        if (period.year && yearOf(playedIn) !== period.year) {
            continue;
        }

        const game = pageGame(record);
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

    const isBeforeEnd = (date) => !period.end || date < period.end;
    const rounds = [];
    for (const { round, year, number } of numbered) {
        const matches = round.pairings.map((pairing) => {
            const game = gameOf.get(pairing.id);
            if (game) {
                game.round = number;
            }

            // for an organiser to say that one of them was the match's
            const linkable = game ? [] : linkableGames(pairing, pairedAt(round), records);

            return {
                bye: pairing.bye,
                players: matchPlayers(pairing, game),
                ...(pairing.result?.type === 'noresult' && { givenUp: true }),
                gameId: game?.gameId,
                ...(linkable.length && {
                    id: pairing.id,
                    linkable: linkable.map((record) => ({ ...pageGame(record), name: record.name }))
                })
            };
        });
        if (
            period.year
                ? year === period.year
                : pairedAt(round) >= period.from && isBeforeEnd(pairedAt(round))
        ) {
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
    const gamesInPeriod = games.filter((game) => isBeforeEnd(game.startedAt));

    return {
        event: { kind: 'league', tag, name: Leagues[tag].name, ...choice },
        rounds: rounds.reverse(),
        games: gamesInPeriod.reverse(),
        // played after the period, for the matches of its rounds
        laterGames: games.filter((game) => !isBeforeEnd(game.startedAt)),
        standings: standingsOf(tag, gamesInPeriod)
    };
}

module.exports = { choosePeriod, leaguePage };
