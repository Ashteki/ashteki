const passport = require('passport');
const dayjs = require('dayjs');

const GameService = require('../services/AshesGameService.js');
const ConfigService = require('../services/ConfigService.js');
const { BotUsername, botGameRow, summarise } = require('../game/solo/BotLiveResults');
const { hasSecret } = require('../sharedSecret');
const { wrapAsync } = require('../util.js');

// options.configService and options.gameService are for tests
module.exports.init = function (server, options = {}) {
    const configService = options.configService || new ConfigService();
    const gameService = options.gameService || new GameService(configService);
    const login = passport.authenticate('jwt', { session: false });
    const hasKey = (req) => hasSecret(req, configService.getValue('botGamesKey'));

    /**
     * The games people played against the lobby bot in the last `months` (default 3), with the
     * bot's results by profile, version, player and deck (server/game/solo/BotLiveResults.js),
     * so profiles chosen by config botProfiles can be compared against people. For site admins,
     * and for scripts that send config botGamesKey as the bearer token (downloadBotReplays.js).
     */
    server.get(
        '/api/bot/games',
        (req, res, next) => (hasKey(req) ? next() : login(req, res, next)),
        wrapAsync(async (req, res) => {
            if (!hasKey(req) && !req.user?.permissions?.isAdmin) {
                return res.status(403).send({ success: false, message: 'Forbidden' });
            }

            const months = Number(req.query.months) > 0 ? Number(req.query.months) : 3;
            const games = await gameService.findByPlayerName(
                BotUsername,
                dayjs().subtract(months, 'months').toDate()
            );
            const rows = games.map(botGameRow).filter(Boolean);
            res.send({ success: true, months, summary: summarise(rows), games: rows });
        })
    );
};
