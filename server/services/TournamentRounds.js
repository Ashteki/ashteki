const crypto = require('crypto');

const { refuse } = require('../events/TournamentError');
const {
    WinnerBloodPoints,
    firstCutPairs,
    nextCutPairs,
    standingsOf,
    withCut
} = require('../events/standings');
const { pairSwiss } = require('../events/swiss');

const CutSizes = [4, 8];

const isPlaying = ({ status }) => status === 'registered';
const lastRound = (event) => event.rounds.at(-1);
const openRound = (event) => {
    const round = lastRound(event);
    return round && !round.closedAt ? round : undefined;
};

// Whether anyone can see the games of a round: their decks and replays
function areGamesShown(event, round) {
    return (
        event.status === 'finished' ||
        (event.status === 'running' &&
            (event.reveal === 'open' || (event.reveal === 'round' && !!round?.closedAt)))
    );
}

/**
 * A tournament's rounds: pairing them, their matches' results, and the standings. A part of
 * TournamentService, whose changes to an event are made one at a time.
 *
 * An event's rounds are { id, pairedAt, stage: 'swiss' | 'cut', deadline, closedAt }, and its cut, once
 * paired, is { size, seeds } with the players' ids. A round is only stored when it is published:
 * until then the organiser's page has it. Its matches are eventMatches (EventService).
 */
class TournamentRounds {
    constructor(tournaments) {
        this.tournaments = tournaments;
    }

    get matches() {
        return this.tournaments.eventService.matches;
    }

    // An event's players and matches, with ids as strings
    async load(event) {
        const [records, stored] = await Promise.all([
            this.tournaments.players.find({ eventId: event._id }).toArray(),
            this.matches.find({ eventId: event._id }).sort({ table: 1 }).toArray()
        ]);
        const matches = stored.map((match) => ({
            ...match,
            players: match.players.map(({ playerId }) => String(playerId))
        }));
        const matchesOf = (stage) => {
            const ids = event.rounds.filter((round) => round.stage === stage).map(({ id }) => id);
            return matches.filter(({ roundId }) => ids.includes(roundId));
        };
        const players = records.map((record) => ({ ...record, id: String(record._id) }));
        const swiss = matchesOf('swiss');
        const paired = new Set(matches.flatMap((match) => match.players));

        return {
            players,
            matches,
            swiss,
            cut: matchesOf('cut'),
            byId: new Map(players.map((player) => [player.id, player])),
            standings: standingsOf(
                players.filter((player) => isPlaying(player) || paired.has(player.id)),
                swiss
            )
        };
    }

    // The event, if its next round can be paired
    async findToPair(slug, user) {
        const event = await this.tournaments.findToManage(slug, user);
        if (event.status !== 'running') {
            refuse('The tournament is not running.');
        }

        if (openRound(event)) {
            refuse('Close the last round first.');
        }

        return event;
    }

    // A cut round's pairs of ids, with the seeds of a new cut
    cutPairs(event, { standings, byId, cut }, size) {
        if (!event.cut) {
            if (!CutSizes.includes(size)) {
                refuse('The top cut can have 4 or 8 players.');
            }

            const seeds = standings
                .filter(({ id }) => isPlaying(byId.get(id)))
                .slice(0, size)
                .map(({ id }) => id);
            if (seeds.length < size) {
                refuse('There are not enough players for that top cut.');
            }

            return { seeds, pairs: firstCutPairs(seeds) };
        }

        const before = cut.filter(({ roundId }) => roundId === lastRound(event).id);
        if (before.length === 1) {
            refuse('The final has been played.');
        }

        const winners = before.map(({ players, result }) =>
            players.find((id) => byId.get(id).username === result.winner)
        );
        return { seeds: event.cut.seeds, pairs: nextCutPairs(winners) };
    }

    /**
     * Suggests the next round, for the organiser to change and publish. Nothing is stored.
     * @param {{ stage: string, size?: number }} choice - size is a new top cut's
     * @returns {Promise<object>} { number, stage, size, pairs, met }: pairs of usernames, with one
     * alone for a bye, and the pairs who have met before
     */
    async draft(slug, user, { stage, size }) {
        const event = await this.findToPair(slug, user);
        const loaded = await this.load(event);
        const nameOf = (id) => loaded.byId.get(id).username;
        const names = (pairs) => pairs.map((pair) => pair.map(nameOf));
        const number = event.rounds.length + 1;
        if (stage === 'cut') {
            const { seeds, pairs } = this.cutPairs(event, loaded, size);
            return { number, stage, size: seeds.length, pairs: names(pairs), met: [] };
        }

        if (event.cut) {
            refuse('The top cut has begun.');
        }

        const meetings = loaded.swiss.filter(({ bye }) => !bye).map(({ players }) => players);
        const byes = new Set(
            loaded.swiss.filter(({ bye }) => bye).map(({ players }) => players[0])
        );
        const players = loaded.standings
            .filter(({ id }) => isPlaying(loaded.byId.get(id)))
            .map(({ id, wins }) => ({ id, wins, hadBye: byes.has(id) }));
        if (players.length < 2) {
            refuse('It needs at least two players.');
        }

        return {
            number,
            stage: 'swiss',
            pairs: names(pairSwiss(players, meetings)),
            met: names(meetings)
        };
    }

    /**
     * Publishes the next round, with the pairs as the organiser wants them
     * @param {{ number: number, stage: string, size?: number, pairs: string[][], deadline?: string }}
     * body - as draft gives it. The number is what keeps a round from being published twice.
     */
    publish(slug, user, body) {
        return this.tournaments.serially(slug, async () => {
            const event = await this.findToPair(slug, user);
            if (body.number !== event.rounds.length + 1) {
                refuse('That round has been published already.');
            }

            const deadline = this.readDeadline(body.deadline);
            const loaded = await this.load(event);
            const idOf = new Map(loaded.players.map(({ username, id }) => [username, id]));
            const pairs = Array.isArray(body.pairs) ? body.pairs : [];
            const ids = pairs.map((pair) =>
                Array.isArray(pair) ? pair.map((name) => idOf.get(name)) : []
            );
            const isCut = body.stage === 'cut';
            let seeds;
            let expected;
            if (isCut) {
                const next = this.cutPairs(event, loaded, body.size);
                seeds = next.seeds;
                expected = next.pairs.flat();
            } else if (event.cut) {
                refuse('The top cut has begun.');
            } else {
                expected = loaded.players.filter(isPlaying).map(({ id }) => id);
            }

            const given = ids.flat();
            const isEach =
                expected.length > 1 &&
                given.length === expected.length &&
                new Set(given).size === given.length &&
                expected.every((id) => given.includes(id));
            const isPaired =
                ids.every(({ length }) => length === 1 || length === 2) &&
                ids.filter(({ length }) => length === 1).length === expected.length % 2;
            if (!isEach || !isPaired) {
                refuse('The players have changed since this was paired. Pair the round again.');
            }

            await this.store(event, user, { isCut, ids, seeds, deadline, byId: loaded.byId });
        });
    }

    async store(event, user, { isCut, ids, seeds, deadline, byId }) {
        const now = this.tournaments.now();
        const round = {
            id: crypto.randomUUID(),
            pairedAt: now,
            stage: isCut ? 'cut' : 'swiss',
            deadline,
            closedAt: null
        };
        await this.matches.insertMany(
            ids.map((pair, table) => ({
                eventId: event._id,
                roundId: round.id,
                pairedAt: now,
                table,
                pairingId: crypto.randomUUID(),
                players: pair.map((id) => ({ playerId: byId.get(id)._id })),
                bye: pair.length === 1,
                ...(pair.length === 1 && {
                    result: { type: 'bye', winner: byId.get(pair[0]).username, at: now }
                })
            }))
        );
        // last, so that the round only shows, and can only be played, once its matches are there
        const rounds = [...event.rounds, round];
        await this.tournaments.change(
            event,
            user,
            'publish round',
            { $set: { rounds, ...(isCut && { cut: { size: seeds.length, seeds } }) } },
            String(rounds.length)
        );
    }

    readDeadline(value) {
        if (!value) {
            return null;
        }

        const date = typeof value === 'string' ? new Date(value) : new Date(NaN);
        return isNaN(date) ? refuse('The deadline is not a date.') : date;
    }

    // Changes the round that is open
    changeRound(event, user, action, changes) {
        const rounds = event.rounds.map((round, i) =>
            i === event.rounds.length - 1 ? { ...round, ...changes } : round
        );
        return this.tournaments.change(
            event,
            user,
            action,
            { $set: { rounds } },
            `${rounds.length}`
        );
    }

    setDeadline(slug, user, value) {
        return this.tournaments.serially(slug, async () => {
            const event = await this.tournaments.findToManage(slug, user);
            if (event.status !== 'running' || !openRound(event)) {
                refuse('No round is open.');
            }

            await this.changeRound(event, user, 'deadline', { deadline: this.readDeadline(value) });
        });
    }

    // Closes the round, whether or not its deadline has passed. Every match needs a result first.
    close(slug, user) {
        return this.tournaments.serially(slug, async () => {
            const event = await this.tournaments.findToManage(slug, user);
            const round = openRound(event);
            if (event.status !== 'running' || !round) {
                refuse('No round is open.');
            }

            const { matches, byId } = await this.load(event);
            const open = matches.filter(({ roundId, result }) => roundId === round.id && !result);
            if (open.length) {
                const names = open.map(({ players }) =>
                    players.map((id) => byId.get(id).username).join(' vs ')
                );
                refuse(`These matches need a result first: ${names.join(', ')}.`);
            }

            await this.changeRound(event, user, 'close round', {
                closedAt: this.tournaments.now()
            });
        });
    }

    /**
     * An organiser enters a match's result, or corrects it. The one before is kept in the log.
     * @param {{ type: string, winner?: string, loserPoints?: number }} body - type is 'played' for a
     * game played elsewhere or wrongly recorded, 'forfeit', 'noresult', or 'open' to have it played
     * again
     */
    setResult(slug, user, pairingId, body) {
        return this.tournaments.serially(slug, async () => {
            const event = await this.tournaments.findToManage(slug, user);
            if (event.status !== 'running') {
                refuse('The tournament is not running.');
            }

            const { matches, byId } = await this.load(event);
            const match =
                matches.find((other) => other.pairingId === pairingId) || refuse('No such match.');
            const round = event.rounds.find(({ id }) => id === match.roundId);
            if (match.bye || !round) {
                refuse('That match has no result to change.');
            }

            // a later cut round was paired by it
            if (round.closedAt && event.cut && round !== lastRound(event)) {
                refuse('The top cut has been paired by this result, so it is fixed.');
            }

            const names = match.players.map((id) => byId.get(id).username);
            const result = this.readResult(body, names, round);
            // the game stays with its match, whoever is said to have won
            const gameId = match.result?.gameId;
            await this.matches.updateOne(
                { _id: match._id },
                result
                    ? {
                          $set: {
                              result: {
                                  ...result,
                                  ...(gameId && { gameId }),
                                  by: user.username,
                                  at: this.tournaments.now()
                              }
                          }
                      }
                    : { $unset: { result: '' } }
            );
            const words = (r) => (r ? [r.type, r.winner].filter(Boolean).join(' ') : 'open');
            await this.tournaments.change(
                event,
                user,
                'result',
                {},
                `round ${event.rounds.indexOf(round) + 1}, ${names.join(' vs ')}: ` +
                    `${words(match.result)} to ${words(result)}`
            );
        });
    }

    readResult({ type, winner, loserPoints }, names, round) {
        if (type === 'open') {
            return round.closedAt ? refuse('That round is closed.') : undefined;
        }

        if (type === 'noresult') {
            return round.stage === 'cut'
                ? refuse('A match of the top cut needs a winner.')
                : { type };
        }

        if (!['played', 'forfeit'].includes(type) || !names.includes(winner)) {
            refuse('Say who won.');
        }

        const points = type === 'played' ? Number(loserPoints || 0) : 0;
        if (!Number.isInteger(points) || points < 0 || points > 100) {
            refuse("The loser's blood points must be a number from 0 to 100.");
        }

        return { type, winner, bloodPoints: { winner: WinnerBloodPoints, loser: points } };
    }

    // The rounds and standings as a user may see them. Match ids are for those who can use them.
    async view(event, user, isOrganiser) {
        const { players, matches, cut, byId, standings } = await this.load(event);
        const me = user && players.find(({ userId }) => userId === String(user.id));
        const viewed = event.rounds.map((round, i) => {
            const isShown = areGamesShown(event, round);
            return {
                number: i + 1,
                stage: round.stage,
                pairedAt: round.pairedAt,
                deadline: round.deadline,
                closedAt: round.closedAt,
                matches: matches
                    .filter(({ roundId }) => roundId === round.id)
                    .map((match) => {
                        const isMine = !!me && match.players.includes(me.id);
                        const { type, winner, bloodPoints, gameId } = match.result || {};
                        return {
                            players: match.players.map((id) => byId.get(id).username),
                            bye: match.bye,
                            isMine,
                            ...((isOrganiser || isMine) && { id: match.pairingId }),
                            ...(match.result && {
                                result: {
                                    type,
                                    winner,
                                    bloodPoints,
                                    ...((isShown || isOrganiser || isMine) && { gameId })
                                }
                            })
                        };
                    })
            };
        });
        const ordered = event.cut ? withCut(standings, event.cut.seeds, cut) : standings;

        return {
            rounds: viewed,
            cutSize: event.cut?.size,
            standings: event.rounds.length
                ? // eslint-disable-next-line no-unused-vars
                  ordered.map(({ id, ...row }) => ({ ...row, status: byId.get(id).status }))
                : []
        };
    }

    // The user's match in each running tournament's open round, for the home screen
    async mine(user) {
        const entries = await this.tournaments.players
            .find({ userId: String(user.id), status: { $in: ['registered', 'dropped'] } })
            .toArray();
        const events = await this.tournaments.events
            .find({
                _id: { $in: entries.map(({ eventId }) => eventId) },
                kind: 'tournament',
                status: 'running'
            })
            .toArray();
        const found = [];
        for (const event of events) {
            const round = openRound(event);
            const { matches, players, byId } = await this.load(event);
            const me = players.find(({ userId }) => userId === String(user.id));
            const match =
                round && matches.find((m) => m.roundId === round.id && m.players.includes(me.id));
            if (match) {
                const opponent = byId.get(match.players.find((id) => id !== me.id));
                found.push({
                    id: match.pairingId,
                    slug: event.slug,
                    name: event.name,
                    round: event.rounds.length,
                    deadline: round.deadline,
                    bye: match.bye,
                    opponent: opponent?.username,
                    opponentDiscord: opponent && (await this.discordNameOf(opponent)),
                    played: !!match.result
                });
            }
        }

        return found;
    }

    async discordNameOf({ userId }) {
        const { needsDiscord, discordLinks } = this.tournaments;
        return needsDiscord ? (await discordLinks.namesOf([userId])).get(userId) : undefined;
    }

    /**
     * Whether a user may see a game: its decks, chat and replay. One of a tournament that hides them
     * is for its players and organisers, and even they have to wait until it has finished.
     * @param {object} game - its record
     */
    async canSeeGame(game, user) {
        if (!game?.pairing) {
            return true;
        }

        const match = await this.matches.findOne({ pairingId: game.pairing.id });
        const event =
            match &&
            (await this.tournaments.events.findOne({ _id: match.eventId, kind: 'tournament' }));
        if (!event) {
            return !game.pairing.tournament; // a league's
        }

        if (!game.finishedAt) {
            return false;
        }

        return (
            areGamesShown(
                event,
                event.rounds.find(({ id }) => id === match.roundId)
            ) ||
            (!!user &&
                (this.tournaments.constructor.isOrganiser(event, user) ||
                    game.players.some(({ name }) => name === user.username)))
        );
    }
}

module.exports = TournamentRounds;
