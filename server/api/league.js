const EventService = require('../services/EventService');
const { wrapAsync } = require('../util');
const ConfigService = require('../services/ConfigService');
const GameService = require('../services/AshesGameService');
const { Leagues } = require('../leagueGames');
const { choosePeriod, leaguePage } = require('../leagueSeasons');

const configService = new ConfigService();

module.exports.init = function (server, options = {}) {
    // options has services for the tests
    const eventService = options.eventService || new EventService(configService);
    const gameService = options.gameService || new GameService(configService);

    // A league's rounds, games and standings, for its page: a year of phx (year), or the last
    // months of ffl (months)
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

            return res.send({ success: true, ...leaguePage(tag, rounds, games, period) });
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
