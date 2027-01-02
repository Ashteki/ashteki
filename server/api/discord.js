const passport = require('passport');

const discordLinks = require('../discordLinks');
const { DiscordLinkError } = require('../services/DiscordLinkService');
const { hasSecret } = require('../sharedSecret');
const { wrapAsync } = require('../util.js');

// The user's own Discord account. options.discordLinks is for tests.
module.exports.init = function (server, options = {}) {
    const links = options.discordLinks || discordLinks();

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

    // For the Discord bot, which knows the secret: whether a Discord account is linked to a user
    server.get(
        '/api/discord/accounts/:discordId',
        wrapAsync(async function (req, res) {
            if (!hasSecret(req, links.discord.settings.lobbySecret)) {
                return res.status(403).send({ message: 'Forbidden' });
            }

            const { discordId } = req.params;
            const user = (await links.usersOf([discordId])).get(discordId);
            res.send({ success: true, linked: !!user });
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
