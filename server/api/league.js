const passport = require('passport');

const EventService = require('../services/EventService');
const { wrapAsync } = require('../util');
const ConfigService = require('../services/ConfigService');
const GameService = require('../services/AshesGameService');
const UserService = require('../services/AshesUserService');
const { Leagues } = require('../leagueGames');
const { choosePeriod, leaguePage } = require('../leagueSeasons');

const configService = new ConfigService();

module.exports.init = function (server, options = {}) {
    // options has services for the tests
    const eventService = options.eventService || new EventService(configService);
    const gameService = options.gameService || new GameService(configService);
    const userService = options.userService || new UserService(configService);
    const login = passport.authenticate('jwt', { session: false });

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
