const { Leagues } = require('./leagueGames');

/**
 * What a league's page shows, worked out from the Discord bot's rounds and the site's games. The
 * answer has the shape of the events planned in docs/tournaments-plan.md, so that those can take
 * over from the bot's rounds without changing the page.
 */

const Bye = 'BYE';
const DayMs = 24 * 60 * 60 * 1000;

// the periods a league without seasons can be shown for, in months (0 is all of it)
const Periods = [3, 12, 0];

// a round's matches can be played until two more have been paired (LeagueService)
const PlayableRounds = 2;

// how long after a year's end games of its last rounds are looked for
const LateGamesMs = 60 * DayMs;

// the first rounds have no datePaired, but a round is stored when it is paired
const pairedAt = (round) => new Date(round.datePaired ?? round._id.getTimestamp());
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

// The winner's name. Some old games have the winner's Phoenixborn instead.
function winnerOf(game) {
    const player =
        game.players.find(({ name }) => name === game.winner) ||
        game.players.find(({ deck }) => deck === game.winner);

    return player?.name;
}

const sameName = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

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
        return paired.filter(({ discordName }) => discordName !== Bye);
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
 * @param {object[]} allRounds - all the league's rounds, their players' names linked
 * @param {object[]} records - the league's games that have a winner, from the period's from to its to
 * @param {object} period - from choosePeriod
 */
function leaguePage(tag, allRounds, records, period) {
    const oldestFirst = [...allRounds].sort((a, b) => pairedAt(a) - pairedAt(b));
    const roundOf = new Map();
    for (const round of oldestFirst) {
        round.pairings.filter(({ id }) => id).forEach(({ id }) => roundOf.set(id, round));
    }

    // the games in the order they finished, without a pairing's later ones
    const gameOf = new Map();
    const games = [];
    for (const record of [...records].sort((a, b) => a.finishedAt - b.finishedAt)) {
        const winner = record.players?.length === 2 && winnerOf(record);
        const pairingId = record.pairing?.id;
        if (!winner || gameOf.has(pairingId)) {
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
            hasReplay: !!record.saveReplay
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
                bye: [pairing.player1, pairing.player2].includes(Bye),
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
