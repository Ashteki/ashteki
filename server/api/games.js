const passport = require('passport');

const GameService = require('../services/AshesGameService.js');
const ConfigService = require('../services/ConfigService.js');
const { wrapAsync } = require('../util.js');
const ReplayService = require('../services/AshesReplayService.js');
const makeTournaments = require('../tournaments');
const optionalLogin = require('./optionalLogin');

const configService = new ConfigService();

const notShown =
    'The games of this tournament are only shown to its players and organisers for now, and once they have finished.';

module.exports.init = function (server, options = {}) {
    // options has services for the tests
    const gameService = options.gameService || new GameService(configService);
    const replayService = options.replayService || new ReplayService(configService);
    const tournaments = options.tournaments || makeTournaments();

    server.get(
        '/api/games',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let games = await gameService.findByUserName(req.user.username, {
                months: req.query.months,
                gameType: req.query.gameType,
                hasReplay: req.query.hasReplay
            });
            res.send({ success: true, games: games });
        })
    );

    server.get(
        '/api/games/:tag',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let games = await gameService.getTaggedGames(req.params.tag, {
                months: req.query.months
            });
            res.send({ success: true, games: games });
        })
    );

    server.get(
        '/api/games/report/:tag',
        // passport.authenticate('jwt', { session: false }),
        wrapAsync(async function (req, res) {
            let report = await gameService.getTagReport(req.params.tag, {
                months: req.query.months,
                pairings: req.query.pairings
            });
            res.send({ success: true, tag: req.params.tag, report: report });
        })
    );

    server.get(
        '/api/game/:id',
        optionalLogin,
        wrapAsync(async function (req, res) {
            let game = await gameService.getGameById(req.params.id);
            if (!(await tournaments.rounds.canSeeGame(game, req.user))) {
                return res.send({ success: false, message: notShown });
            }

            if (game && !game.finishedAt) {
                // the players know the game's id, and shouldn't see each other's deck
                delete game.decks;
            }

            res.attachment(req.params.id + '.json');
            // res.type('.json');
            res.send({ success: true, game: game });
        })
    );

    server.get(
        '/api/game/:id/chat',
        optionalLogin,
        wrapAsync(async function (req, res) {
            let game = await gameService.getGameById(req.params.id);
            if (!(await tournaments.rounds.canSeeGame(game, req.user))) {
                return res.send(notShown);
            }

            // res.attachment(req.params.id + '-chat.txt');
            // res.type('.json');
            res.send('<pre>' + game.chat + '</pre>');
        })
    );

    server.get(
        '/api/game/:id/replay',
        optionalLogin,
        wrapAsync(async function (req, res) {
            // the replay has both hands and decks
            const game = await gameService.getGameById(req.params.id);
            if (!(await tournaments.rounds.canSeeGame(game, req.user))) {
                return res.send({ success: false, message: notShown });
            }

            let replay = await replayService.getReplayForGame(req.params.id);
            // res.attachment(req.params.id + '-chat.txt');
            // res.type('.json');
            res.send({ success: true, replay: replay });
        })
    );
};
