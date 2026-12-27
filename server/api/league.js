const LeagueService = require('../services/LeagueService');
const { wrapAsync } = require('../util');
const ConfigService = require('../services/ConfigService');
const GameService = require('../services/AshesGameService');
const { Leagues } = require('../leagueGames');

const configService = new ConfigService();
const leagueService = new LeagueService(configService);
const gameService = new GameService(configService);

module.exports.init = function (server) {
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
