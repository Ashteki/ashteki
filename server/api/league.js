const LeagueService = require('../services/LeagueService');
const { wrapAsync } = require('../util');
const ConfigService = require('../services/ConfigService');
const GameService = require('../services/AshesGameService');
const { Leagues } = require('../leagueGames');
const { choosePeriod, leaguePage } = require('../leagueSeasons');

const configService = new ConfigService();

module.exports.init = function (server, options = {}) {
    // options has services for the tests
    const leagueService = options.leagueService || new LeagueService(configService);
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

            const [rounds, nameLinks] = await Promise.all([
                leagueService.getRounds(tag),
                leagueService.getNameLinks()
            ]);
            LeagueService.linkNames(
                rounds.flatMap((round) => round.pairings),
                nameLinks
            );
            const period = choosePeriod(tag, rounds, req.query, new Date());
            const games = await gameService.findLeagueGames(
                tag.toUpperCase(),
                period.from,
                period.to
            );

            return res.send({ success: true, ...leaguePage(tag, rounds, games, period) });
        })
    );

    server.get(
        '/api/league/:tag/pairings',
        // passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const pairings = await leagueService.getLatest(req.params.tag);

            const nameLinks = await leagueService.getNameLinks();
            LeagueService.linkNames(pairings.pairings, nameLinks);
            for (let p of pairings.pairings) {
                if (p.id) {
                    const game = await gameService.getLeagueGame(p.id);
                    if (game) {
                        p.played = true;
                    }
                }
            }

            return res.send({ success: true, pairings: pairings });
        })
    );

    server.get(
        '/api/league/pairings',
        // passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            const nameLinks = await leagueService.getNameLinks();
            const leagues = Object.keys(Leagues);

            const pairings = {};
            for await (const tag of leagues) {
                const results = await leagueService.getPrevious(tag);
                for await (const result of results) {
                    LeagueService.linkNames(result.pairings, nameLinks);
                    for (let p of result.pairings) {
                        if (p.id) {
                            const game = await gameService.getLeagueGame(p.id);
                            if (game) {
                                p.played = true;
                            }
                        }
                    }
                }
                pairings[tag] = results;
            }

            return res.send({ success: true, pairings: pairings });
        })
    );
};
