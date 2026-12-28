const { mainDb } = require('./db');
const { Leagues } = require('../leagueGames');

const Bye = 'BYE';

// how a user is known (linkedBy) when that is certain
const CertainLinks = ['discord', 'link', 'organiser'];
// those that an organiser can't change
const FirmLinks = ['discord', 'link'];

// how many of a league's latest rounds can be played
const PlayableRounds = 2;

/**
 * Events: the leagues' seasons and the tournaments (docs/tournaments-plan.md). They are
 * the permanent record, so nothing here deletes.
 *
 * - events: { slug, kind: 'league', tag, year, name, status, rounds: [{ id, pairedAt, withIds }] }, or
 *   of kind 'tournament', which TournamentService looks after. withIds is set on a round copied with
 *   its players' Discord ids.
 * - eventPlayers: { eventId, key, discordId, discordName, userId, username, linkedBy, status }, one
 *   for each player in an event. key is what makes them one player: the Discord id, or the name in
 *   rounds from before those had ids. linkedBy says how the user is known: 'discord' for a linked
 *   Discord account, 'link' for the Discord bot's !link, 'organiser' for an organiser's on the
 *   league's page, 'game' for having played one of the player's matches. A discordId is never sent to
 *   clients.
 * - eventMatches: { eventId, roundId, pairedAt, table, pairingId, players: [{ playerId }], bye,
 *   result }, one for each pairing. A game's pairing.id is its match's pairingId.
 */
class EventService {
    // db is for tests
    constructor(configService, db) {
        this.configService = configService;
        this.db = db;
    }

    // opened on first use, as the services are made before there is a database in some tests
    collection(name) {
        this.db = this.db || mainDb(this.configService);
        return this.db.collection(name);
    }

    get events() {
        return this.collection('events');
    }

    get players() {
        return this.collection('eventPlayers');
    }

    get matches() {
        return this.collection('eventMatches');
    }

    // The unique indexes keep a round from being added twice, so they have to be there first
    async index() {
        if (!this.indexed) {
            await this.events.createIndex({ slug: 1 }, { unique: true });
            await this.players.createIndex({ eventId: 1, key: 1 }, { unique: true });
            await this.matches.createIndex({ pairingId: 1 }, { unique: true });
            await this.matches.createIndex({ eventId: 1 });
            await this.matches.createIndex({ roundId: 1 });
            this.indexed = true;
        }
    }

    findLeagueEvents(tag) {
        return this.events.find({ kind: 'league', tag }).toArray();
    }

    /**
     * Adds a round the Discord bot paired, to the league's event, or its event of that year. Adding
     * it again finishes a round that was only partly added, and one that was added without its
     * players' Discord ids gets them; otherwise it changes nothing.
     * @param {string} tag - phx or ffl
     * @param {{ id: string, pairedAt: Date, pairings: object[] }} round - its pairings with an id
     */
    async addLeagueRound(tag, round) {
        const { name, yearly } = Leagues[tag];
        const year = yearly ? round.pairedAt.getUTCFullYear() : undefined;
        const slug = yearly ? `${tag}-${year}` : tag;
        await this.events.updateOne(
            { slug },
            {
                $setOnInsert: {
                    kind: 'league',
                    tag,
                    ...(yearly && { year }),
                    name: yearly ? `${name} ${year}` : name,
                    status: 'running',
                    rounds: []
                }
            },
            { upsert: true }
        );
        const { _id: eventId } = await this.events.findOne({ slug });

        const playersOf = ({ player1, player1Id, player2, player2Id }) =>
            [
                { discordName: player1, discordId: player1Id },
                { discordName: player2, discordId: player2Id }
            ].filter(({ discordName }) => discordName !== Bye);
        const keyOf = ({ discordName, discordId }) =>
            discordId ? `id:${discordId}` : `discord:${discordName}`;
        const withIds = round.pairings.some((pairing) =>
            playersOf(pairing).some(({ discordId }) => discordId)
        );
        const paired = new Map(
            round.pairings.flatMap(playersOf).map((player) => [keyOf(player), player])
        );
        await this.upsertAll(
            this.players,
            [...paired].map(([key, { discordName, discordId }]) => ({
                filter: { eventId, key },
                insert: {
                    ...(discordId && { discordId }),
                    discordName,
                    status: 'registered'
                }
            }))
        );
        const players = await this.players.find({ eventId }).toArray();
        const idOf = new Map(players.map((player) => [player.key, player._id]));

        await this.upsertAll(
            this.matches,
            round.pairings.map((pairing, table) => {
                const playing = playersOf(pairing);
                return {
                    filter: { pairingId: pairing.id },
                    insert: {
                        eventId,
                        roundId: round.id,
                        pairedAt: round.pairedAt,
                        table,
                        bye: playing.length < 2
                    },
                    // also of a match that was added without their ids
                    set: { players: playing.map((p) => ({ playerId: idOf.get(keyOf(p)) })) }
                };
            })
        );

        // last, so that the round only shows once its matches are there
        await this.events.updateOne(
            { _id: eventId, 'rounds.id': { $ne: round.id } },
            { $push: { rounds: { id: round.id, pairedAt: round.pairedAt } } }
        );
        if (withIds) {
            await this.events.updateOne(
                { _id: eventId, 'rounds.id': round.id },
                { $set: { 'rounds.$.withIds': true } }
            );
        }
    }

    async upsertAll(collection, entries) {
        if (entries.length) {
            await collection.bulkWrite(
                entries.map(({ filter, insert, set }) => ({
                    updateOne: {
                        filter,
                        update: { $setOnInsert: insert, ...(set && { $set: set }) },
                        upsert: true
                    }
                }))
            );
        }
    }

    // A yearly league's earlier events are over once a new year has begun
    async finishEarlierYears(tag) {
        const years = (await this.findLeagueEvents(tag)).map((event) => event.year);
        await this.events.updateMany(
            { kind: 'league', tag, status: 'running', year: { $lt: Math.max(...years) } },
            { $set: { status: 'finished' } }
        );
    }

    // The tournaments that are for the players of a league's event, such as phx-2027
    findTournamentsOf(league) {
        return this.events
            .find(
                { kind: 'tournament', league, status: { $nin: ['draft', 'cancelled'] } },
                { projection: { _id: 0, slug: 1, name: 1 } }
            )
            .toArray();
    }

    // The players of every league
    async findLeaguePlayers() {
        const events = await this.events
            .find({ kind: 'league' }, { projection: { _id: 1 } })
            .toArray();

        return this.players.find({ eventId: { $in: events.map((event) => event._id) } }).toArray();
    }

    findPlayersByIds(ids) {
        return this.players.find({ _id: { $in: ids } }).toArray();
    }

    /**
     * A league's Discord names that have no link of their own, those of unknown users first
     * @returns {Promise<{ discordName: string, username?: string }[]>}
     */
    async findNamesToLink(tag) {
        const events = await this.findLeagueEvents(tag);
        const players = await this.players
            .find({
                eventId: { $in: events.map((event) => event._id) },
                linkedBy: { $nin: FirmLinks }
            })
            .toArray();
        const names = new Map();
        for (const { discordName, username } of players) {
            names.set(discordName, username || names.get(discordName));
        }

        return [...names]
            .map(([discordName, username]) => ({ discordName, username }))
            .sort(
                (a, b) => !!a.username - !!b.username || a.discordName.localeCompare(b.discordName)
            );
    }

    // Says which user a Discord name is, in every league event. The bot's links and
    // linked Discord accounts stay.
    async linkName(discordName, user) {
        const { matchedCount } = await this.players.updateMany(
            { discordName, linkedBy: { $nin: FirmLinks } },
            {
                $set: {
                    userId: String(user._id),
                    username: user.username,
                    linkedBy: 'organiser'
                }
            }
        );

        return matchedCount > 0;
    }

    // Says which user a player is. linkedBy is as on eventPlayers
    setPlayerUser(playerId, user, linkedBy) {
        return this.players.updateOne(
            { _id: playerId },
            { $set: { userId: String(user._id), username: user.username, linkedBy } }
        );
    }

    // The matches to be played that were paired since a time
    findOpenMatches(since) {
        return this.matches.find({ bye: false, result: null, pairedAt: { $gte: since } }).toArray();
    }

    findOpenMatch(pairingId) {
        return this.matches.findOne({ pairingId, bye: false, result: null });
    }

    /**
     * The matches a user still has to play in a league, the latest first. They are the user's by a
     * link or a game, not only by a Discord name like theirs.
     * @returns {Promise<{ id: string, pairedAt: Date, opponent: object }[]>} the opponent as on
     * eventPlayers
     */
    async findMatchesToPlay(tag, userId) {
        const events = await this.findLeagueEvents(tag);
        const rounds = EventService.latestRounds(events, PlayableRounds);
        const matches = await this.matches
            .find({ roundId: { $in: rounds.map(({ id }) => id) }, bye: false, result: null })
            .sort({ pairedAt: -1 })
            .toArray();
        const players = new Map(
            (
                await this.findPlayersByIds(
                    matches.flatMap((match) => match.players.map(({ playerId }) => playerId))
                )
            ).map((player) => [player._id.toString(), player])
        );

        return matches.flatMap(({ pairingId, pairedAt, players: pair }) => {
            const both = pair.map(({ playerId }) => players.get(playerId.toString()));
            const mine = both.findIndex((player) => player?.userId === String(userId));
            return mine < 0 ? [] : [{ id: pairingId, pairedAt, opponent: both[1 - mine] }];
        });
    }

    // Closes a match that won't be played. False if it has a result already.
    async giveUpMatch(pairingId, username) {
        const { modifiedCount } = await this.setResult(pairingId, {
            type: 'noresult',
            by: username,
            at: new Date()
        });

        return modifiedCount > 0;
    }

    // Says which game was played of a match that was given its result without one
    attachGame(pairingId, gameId) {
        return this.matches.updateOne(
            { pairingId, result: { $ne: null }, 'result.gameId': null },
            { $set: { 'result.gameId': gameId } }
        );
    }

    // Gives a match its result. One that has a result keeps it.
    setResult(pairingId, result) {
        return this.matches.updateOne({ pairingId, result: null }, { $set: { result } });
    }

    static latestRounds(events, count) {
        return events
            .flatMap((event) => event.rounds)
            .sort((a, b) => a.pairedAt - b.pairedAt)
            .slice(-count);
    }

    // A match as a pairing, as the Discord bot, a league game and the league pages have it
    static pairingOf(match, playersById) {
        const [first, second] = match.players.map(({ playerId }) =>
            playersById.get(playerId.toString())
        );

        return {
            id: match.pairingId,
            // a tournament's players have only usernames
            player1: first?.discordName ?? first?.username,
            player2: match.bye ? Bye : (second?.discordName ?? second?.username),
            ashtekiP1: first?.username,
            ashtekiP2: second?.username,
            // whether it's certain who both players are, so no one else may take a seat
            reserved:
                !match.bye &&
                [first, second].every(
                    (player) =>
                        CertainLinks.includes(player?.linkedBy) ||
                        (!!player?.userId && !player.linkedBy)
                ),
            bye: match.bye,
            played: !!match.result,
            result: match.result
        };
    }

    /**
     * A league's rounds, oldest first: [{ tag, datePaired, pairings }]
     * @param {string} tag - phx or ffl
     * @param {number} [latest] - only so many of the last ones
     */
    async getLeagueRounds(tag, latest = Infinity) {
        const events = await this.findLeagueEvents(tag);
        const rounds = EventService.latestRounds(events, latest);
        const inEvents = { eventId: { $in: events.map((event) => event._id) } };
        const [matches, players] = await Promise.all([
            this.matches
                .find(
                    Number.isFinite(latest)
                        ? { roundId: { $in: rounds.map((round) => round.id) } }
                        : inEvents
                )
                .sort({ table: 1 })
                .toArray(),
            this.players.find(inEvents).toArray()
        ]);
        const playersById = new Map(players.map((player) => [player._id.toString(), player]));
        const pairings = new Map(rounds.map((round) => [round.id, []]));
        for (const match of matches) {
            pairings.get(match.roundId)?.push(EventService.pairingOf(match, playersById));
        }

        return rounds.map((round) => ({
            tag,
            datePaired: round.pairedAt,
            pairings: pairings.get(round.id)
        }));
    }

    // The rounds of a league that can be played, the latest first
    async getPlayableRounds(tag) {
        return (await this.getLeagueRounds(tag, PlayableRounds)).reverse();
    }

    /**
     * @returns {Promise<{ tag?: string, tournament?: object, pairedAt?: Date, pairing: object,
     * playable: boolean, decks: object }>} a match, or null, with its league's tag and when it was
     * paired, or its tournament's event. playable is whether its round still is. decks has those the players submitted, by username.
     */
    async findMatch(pairingId) {
        const match =
            typeof pairingId === 'string' ? await this.matches.findOne({ pairingId }) : null;
        if (!match) {
            return null;
        }

        const event = await this.events.findOne({ _id: match.eventId });
        const players = await this.findPlayersByIds(match.players.map(({ playerId }) => playerId));
        const pairing = EventService.pairingOf(
            match,
            new Map(players.map((player) => [player._id.toString(), player]))
        );
        if (event.kind === 'tournament') {
            const round = event.rounds.find(({ id }) => id === match.roundId);
            return {
                tournament: event,
                pairing,
                playable: event.status === 'running' && !!round && !round.closedAt,
                decks: Object.fromEntries(
                    players
                        .filter(({ deck }) => deck && event.decks !== 'none')
                        .map(({ username, deck }) => [username, deck])
                )
            };
        }

        const { tag } = event;
        const events = await this.findLeagueEvents(tag);
        return {
            tag,
            pairedAt: match.pairedAt,
            pairing,
            decks: {},
            playable: EventService.latestRounds(events, PlayableRounds).some(
                (round) => round.id === match.roundId
            )
        };
    }
}

EventService.PlayableRounds = PlayableRounds;

module.exports = EventService;
