const passport = require('passport');
const dayjs = require('dayjs');

const GameService = require('../services/AshesGameService.js');
const ConfigService = require('../services/ConfigService.js');
const { BotUsername, botGameRow, summarise } = require('../game/solo/BotLiveResults');
const { wrapAsync } = require('../util.js');

const gameService = new GameService(new ConfigService());

module.exports.init = function (server) {
    /**
     * The games people played against the lobby bot in the last `months` (default 3), with the
     * bot's results by profile, version, player and deck (server/game/solo/BotLiveResults.js),
     * so profiles chosen by config botProfiles can be compared against people.
     */
    server.get(
        '/api/bot/games',
        passport.authenticate('jwt', { session: false }),
        wrapAsync(async (req, res) => {
            if (!req.user.permissions || !req.user.permissions.canManageGames) {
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
