const passport = require('passport');

const logger = require('../log');
const EventService = require('../services/EventService');
const { wrapAsync } = require('../util');
const ConfigService = require('../services/ConfigService');
const GameService = require('../services/AshesGameService');
const UserService = require('../services/AshesUserService');
const { Leagues, LinkableMs, leagueGameDetails, linkableGames } = require('../leagueGames');
const { choosePeriod, leaguePage } = require('../leagueSeasons');
const discordLinks = require('../discordLinks');
const { DiscordLinkError } = require('../services/DiscordLinkService');
const LeagueMemberService = require('../services/LeagueMemberService');

const configService = new ConfigService();

module.exports.init = function (server, options = {}) {
    // options has services for the tests
    const eventService = options.eventService || new EventService(configService);
    const gameService = options.gameService || new GameService(configService);
    const userService = options.userService || new UserService(configService);
    const login = passport.authenticate('jwt', { session: false });

    // made on first use, as some tests of the other routes have no database
    let leagueMembers = options.leagueMembers;
    const getLeagueMembers = () => {
        if (!leagueMembers) {
            const links = discordLinks();
            leagueMembers = new LeagueMemberService({
                eventService,
                discordLinks: links,
                discord: links.discord,
                isPlayingMatch: (username, pairingId) =>
                    !!options.lobby?.isPlayingMatch(username, pairingId)
            });
        }

        return leagueMembers;
    };

    // What the user does in a league. A refusal is a normal answer (200), as the client shows a
    // message only from those.
    const membership = (method, path, action) =>
        server[method](
            `/api/leagues/:tag${path}`,
            login,
            wrapAsync(async function (req, res) {
                const { tag } = req.params;
                if (!Object.hasOwn(Leagues, tag)) {
                    return res.status(404).send({ success: false, message: 'No such league' });
                }

                try {
                    const answer = await action(getLeagueMembers(), tag, req.user, req.body || {});
                    res.send({ success: true, ...answer });
                } catch (err) {
                    if (!(err instanceof DiscordLinkError)) {
                        throw err;
                    }

                    res.send({ success: false, message: err.message });
                }
            })
        );

    membership('get', '/me', (members, tag, user) => members.view(tag, user));
    membership('post', '/join', (members, tag, user) => members.join(tag, user));
    membership('post', '/leave', (members, tag, user, { giveUp }) =>
        members.leave(tag, user, giveUp === true)
    );

    // Whether the request is a tournament organiser's for a league; else sends the error response
    const canLink = (req, res) => {
        if (!req.user.permissions?.canManageTournaments) {
            res.status(403).send({ message: 'Forbidden' });
            return false;
        }

        if (!Object.hasOwn(Leagues, req.params.tag)) {
            res.status(404).send({ success: false, message: 'No such league' });
            return false;
        }

        return true;
    };

    // The league's Discord names that the bot has no link for
    server.get(
        '/api/leagues/:tag/names',
        login,
        wrapAsync(async function (req, res) {
            if (canLink(req, res)) {
                const names = await eventService.findNamesToLink(req.params.tag);
                res.send({ success: true, names });
            }
        })
    );

    // Says which user a Discord name is
    server.put(
        '/api/leagues/:tag/names',
        login,
        wrapAsync(async function (req, res) {
            if (!canLink(req, res)) {
                return;
            }

            const { discordName, username } = req.body;
            if (typeof discordName !== 'string' || typeof username !== 'string') {
                return res.status(400).send({ success: false, message: 'Bad request' });
            }

            const user = await userService.getUserByUsername(username.trim());
            if (!user) {
                return res.send({ success: false, message: `There is no user ${username}.` });
            }

            if (!(await eventService.linkName(discordName, user))) {
                return res.send({
                    success: false,
                    message: `${discordName} is not a name that can be linked.`
                });
            }

            res.send({ success: true, username: user.username });
        })
    );

    // Says that a game started without its pairing was a match's, which gives the match its result
    server.put(
        '/api/leagues/:tag/matches/:pairingId/game',
        login,
        wrapAsync(async function (req, res) {
            if (!canLink(req, res)) {
                return;
            }

            const { tag, pairingId } = req.params;
            const { gameId } = req.body;
            const refuse = (message) => res.send({ success: false, message });
            const match = await eventService.findMatch(pairingId);
            if (match?.tag !== tag) {
                return refuse('No such match.');
            }

            if (match.pairing.result) {
                return refuse('The match has a result already.');
            }

            const { pairedAt, pairing } = match;
            const records = await gameService.findLeagueGames(
                tag.toUpperCase(),
                pairedAt,
                new Date(pairedAt.getTime() + LinkableMs + 1)
            );
            const isLinkable = linkableGames(pairing, pairedAt, records).some(
                (game) => game.gameId === gameId
            );
            const linked =
                isLinkable &&
                (await gameService.linkPairing(gameId, {
                    ...leagueGameDetails(tag, pairing).pairing,
                    linkedBy: req.user.username
                }));
            if (!linked) {
                return refuse("That game can't be linked to this match.");
            }

            logger.info(`${req.user.username} linked game ${gameId} to ${tag} match ${pairingId}`);
            // if this fails, LeagueSync's next run finds the game by its pairing
            const [game] = await gameService.findPairingGames([pairingId]);
            await options.lobby.getLeagueSync().recordGame({ ...game, pairingId });
            res.send({ success: true });
        })
    );

    // A league's rounds, games and standings, for its page: a year of phx (year), or a
    // period of ffl (months: this or last for a calendar month, or how many months back)
    server.get(
        '/api/leagues/:tag',
        wrapAsync(async function (req, res) {
            const { tag } = req.params;
            if (!Object.hasOwn(Leagues, tag)) {
                return res.status(404).send({ success: false, message: 'No such league' });
            }

            const rounds = await eventService.getLeagueRounds(tag);
            const period = choosePeriod(tag, rounds, req.query, new Date());
            const games = await gameService.findLeagueGames(
                tag.toUpperCase(),
                period.from,
                period.to
            );

            const tournaments = period.year
                ? await eventService.findTournamentsOf(`${tag}-${period.year}`)
                : [];

            return res.send({
                success: true,
                ...leaguePage(tag, rounds, games, period),
                tournaments
            });
        })
    );

    // The rounds of each league that can be played, for the home screen
    server.get(
        '/api/league/pairings',
        wrapAsync(async function (req, res) {
            const pairings = {};
            for (const tag of Object.keys(Leagues)) {
                pairings[tag] = await eventService.getPlayableRounds(tag);
            }

            return res.send({ success: true, pairings: pairings });
        })
    );
};
