const passport = require('passport');

const ConfigService = require('../services/ConfigService');
const { DiscordLinkError, DiscordLinkService } = require('../services/DiscordLinkService');
const DiscordService = require('../services/DiscordService');
const { wrapAsync } = require('../util.js');

function makeLinks() {
    const configService = new ConfigService();
    return new DiscordLinkService(
        configService,
        new DiscordService(configService.getValue('discord'))
    );
}

// The user's own Discord account. options.discordLinks is for tests.
module.exports.init = function (server, options = {}) {
    const links = options.discordLinks || makeLinks();

    // A refusal is a normal answer (200), as the client shows a message only from those
    const route = (method, path, action) =>
        server[method](
            path,
            passport.authenticate('jwt', { session: false }),
            wrapAsync(async function (req, res) {
                try {
                    res.send({ success: true, ...(await action(req.user.id, req.body || {})) });
                } catch (err) {
                    if (!(err instanceof DiscordLinkError)) {
                        throw err;
                    }

                    res.send({ success: false, message: err.message });
                }
            })
        );

    route('get', '/api/account/discord', (userId) => links.view(userId));
    route('post', '/api/account/discord/start', async (userId) => ({
        url: await links.start(userId)
    }));
    route('post', '/api/account/discord', (userId, { code, state }) =>
        links.finish(userId, code, state)
    );
    route('delete', '/api/account/discord', (userId) => links.unlink(userId));
};
