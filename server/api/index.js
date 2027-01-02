const account = require('./account');
const decks = require('./decks');
const games = require('./games');
const stats = require('./stats');
const cards = require('./cards');
const user = require('./user');
const league = require('./league');
const banlist = require('./banlist');
const status = require('./status');
const bot = require('./bot');
const events = require('./events');
const discord = require('./discord');
const wrapped = require('./wrapped');

module.exports.init = function (server, options) {
    account.init(server, options);
    decks.init(server);
    games.init(server);
    stats.init(server);
    cards.init(server);
    user.init(server);
    banlist.init(server);
    league.init(server, { lobby: options?.lobby });
    status.init(server, options);
    bot.init(server);
    events.init(server);
    discord.init(server);
    wrapped.init(server);
};
