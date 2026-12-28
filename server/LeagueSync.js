const logger = require('./log');
const { WinnerBloodPoints } = require('./events/standings');
const { Leagues, sameName, winnerOf } = require('./leagueGames');

const SyncMs = 2 * 60 * 1000;
// how old a match can be and still have its game looked for each time
const RecentMs = 90 * 24 * 60 * 60 * 1000;

/**
 * Keeps the leagues' events up to date, and records the results of the tournaments' games too: copies the rounds the Discord bot pairs, with all past ones
 * the first time, finds which users their Discord names are, and records the results of their games.
 * Everything can be done again without harm, so whatever is missed while a database is away is
 * put right by the next run.
 */
class LeagueSync {
    constructor({ leagueService, eventService, gameService, userService, discordLinks }) {
        this.leagueService = leagueService;
        this.eventService = eventService;
        this.gameService = gameService;
        this.userService = userService;
        this.discordLinks = discordLinks;
        this.checkedAll = false; // whether every match, however old, has had its game looked for
    }

    start() {
        const run = () =>
            this.run().catch((err) => {
                // one line for an outage, or a local lobby without the leagues' database
                if (err.message !== this.lastError) {
                    this.lastError = err.message;
                    logger.error('Could not update the leagues', err);
                }
            });
        run();
        setInterval(run, SyncMs).unref();
    }

    // Runs one at a time: a call during a run waits for that one
    run() {
        if (!this.running) {
            this.running = this.sync().finally(() => {
                this.running = undefined;
            });
        }

        return this.running;
    }

    async sync() {
        await this.eventService.index();
        const rounds = await this.copyRounds();
        const linked = await this.linkPlayers();
        const results = await this.findResults();
        this.lastError = undefined;
        if (rounds || linked || results) {
            logger.info(
                `leagues: ${rounds} new rounds, ${linked} players linked, ${results} results found`
            );
        }

        return { rounds, linked, results };
    }

    async copyRounds() {
        let count = 0;
        for (const tag of Object.keys(Leagues)) {
            const events = await this.eventService.findLeagueEvents(tag);
            const known = events.flatMap((event) => event.rounds);
            const rounds = await this.leagueService.getRoundsToCopy(tag, known);
            for (const round of rounds) {
                const id = String(round._id);
                await this.eventService.addLeagueRound(tag, {
                    id,
                    // the first rounds have no datePaired, but a round is stored when it is paired
                    pairedAt: new Date(round.datePaired ?? round._id.getTimestamp()),
                    // pairings have had an id only since 2024
                    pairings: round.pairings.map((pairing, i) => ({
                        ...pairing,
                        id: pairing.id || `${id}-${i}`
                    }))
                });
            }

            if (rounds.length && Leagues[tag].yearly) {
                await this.eventService.finishEarlierYears(tag);
            }

            const knownIds = known.map(({ id }) => id);
            count += rounds.filter(({ _id }) => !knownIds.includes(String(_id))).length;
        }

        return count;
    }

    /**
     * Finds the users the players are: the one who linked the player's Discord account, or else the
     * one the bot has a link to for the name. Both outweigh what an organiser said or a game showed,
     * which hold for the same name in a player's other records, such as those of a new year.
     */
    async linkPlayers() {
        const links = new Map();
        for (const { discordName, ashtekiName } of await this.leagueService.getNameLinks()) {
            if (ashtekiName && !links.has(discordName)) {
                links.set(discordName, ashtekiName);
            }
        }

        const users = new Map();
        let count = 0;
        const players = await this.eventService.findLeaguePlayers();
        const accounts = await this.discordLinks.usersOf(
            players.flatMap(({ discordId }) => discordId || [])
        );
        const knownAs = (kind) =>
            players
                .filter(({ linkedBy }) => linkedBy === kind)
                .map((player) => [player.discordName, player]);
        const knownByName = new Map([...knownAs('game'), ...knownAs('organiser')]);
        for (const player of players) {
            const account = accounts.get(player.discordId);
            if (account) {
                if (player.linkedBy !== 'discord' || player.userId !== String(account._id)) {
                    await this.eventService.setPlayerUser(player._id, account, 'discord');
                    count++;
                }

                continue;
            }

            // theirs was linked when they were paired, and has been unlinked since
            if (player.linkedBy === 'discord') {
                continue;
            }

            const name = links.get(player.discordName);
            const known = knownByName.get(player.discordName);
            if (!name && !player.username && known) {
                const user = { _id: known.userId, username: known.username };
                await this.eventService.setPlayerUser(player._id, user, known.linkedBy);
                count++;
            }

            if (!name || (player.linkedBy === 'link' && sameName(player.username, name))) {
                continue;
            }

            if (!users.has(name)) {
                users.set(name, await this.userService.getUserByUsername(name));
            }

            // a link can be mistyped, or to a user who has been renamed since
            if (users.get(name)) {
                await this.eventService.setPlayerUser(player._id, users.get(name), 'link');
                count++;
            }
        }

        return count;
    }

    // Records the results of games whose end the lobby missed, or that are older than the events
    async findResults() {
        const since = new Date(this.checkedAll ? Date.now() - RecentMs : 0);
        const matches = await this.eventService.findOpenMatches(since);
        const games = await this.gameService.findPairingGames(
            matches.map((match) => match.pairingId)
        );
        const gameOf = new Map();
        for (const game of games) {
            if (!gameOf.has(game.pairing.id) && winnerOf(game)) {
                gameOf.set(game.pairing.id, game);
            }
        }

        const count = await this.settle(
            matches
                .filter((match) => gameOf.has(match.pairingId))
                .map((match) => ({ match, game: gameOf.get(match.pairingId) }))
        );
        this.checkedAll = true;

        return count;
    }

    /**
     * Records the result of a match's game that has just finished. Without a winner the match is
     * still to be played.
     * @param {object} game - the game's save state
     */
    async recordGame(game) {
        if (!winnerOf(game)) {
            return;
        }

        const match = await this.eventService.findOpenMatch(game.pairingId);
        if (match) {
            await this.settle([{ match, game }]);
        } else {
            // an organiser gave it a result while it was being played
            await this.eventService.attachGame(game.pairingId, game.gameId);
        }
    }

    async settle(decided) {
        await this.identifyPlayers(decided);
        for (const { match, game } of decided) {
            const winner = winnerOf(game);
            const { wounds } = game.players.find((player) => player.name === winner);
            await this.eventService.setResult(match.pairingId, {
                type: 'played',
                winner,
                // the loser has a point for each wound on the winner's Phoenixborn
                bloodPoints: { winner: WinnerBloodPoints, loser: wounds ?? null },
                gameId: game.gameId,
                at: new Date(game.finishedAt)
            });
        }

        return decided.length;
    }

    /**
     * A player with no link whose opponent is known must be the other player of their game, if
     * their games agree. Each one found can show who another is.
     */
    async identifyPlayers(decided) {
        const ids = decided.flatMap(({ match }) => match.players.map(({ playerId }) => playerId));
        const players = new Map(
            (await this.eventService.findPlayersByIds(ids)).map((player) => [
                String(player._id),
                player
            ])
        );
        const isPlayer = (player, name) =>
            sameName(player.username, name) || sameName(player.discordName, name);

        let found = true;
        while (found) {
            found = false;
            const candidates = new Map();
            for (const { match, game } of decided) {
                const pair = match.players.map(({ playerId }) => players.get(String(playerId)));
                const names = game.players.map(({ name }) => name);
                pair.forEach((player, i) => {
                    const opponentAt = names.findIndex((name) => isPlayer(pair[1 - i], name));
                    if (!player.username && !player.tried && opponentAt >= 0) {
                        const seen = candidates.get(player) || new Set();
                        candidates.set(player, seen.add(names[1 - opponentAt]));
                    }
                });
            }

            for (const [player, names] of candidates) {
                player.tried = true;
                const user =
                    names.size === 1 && (await this.userService.getUserByUsername([...names][0]));
                if (user) {
                    player.username = user.username;
                    found = true;
                    await this.eventService.setPlayerUser(player._id, user, 'game');
                }
            }
        }
    }
}

module.exports = LeagueSync;
