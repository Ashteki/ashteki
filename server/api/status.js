// Public, no login: how many games the lobby has. `npm run release` checks it before deploying.
module.exports.init = function (server, options = {}) {
    server.get('/api/status', function (req, res) {
        if (!options.lobby) {
            return res.status(503).send({ success: false, message: 'Lobby not ready' });
        }

        const games = options.lobby.getGameCounts();
        res.set('Cache-Control', 'no-store');
        res.send({ success: true, runningGames: games.running, pendingGames: games.pending });
    });
};
