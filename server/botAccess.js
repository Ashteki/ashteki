// Who may play the lobby bot: config botAccess (BOT_ACCESS in production). Playtesters always
// may; 'supporters' adds Patreon supporters, 'everyone' anyone logged in. The client mirrors
// canPlayBot to show the bot's button (client/botAccess.mjs).
const BotAccess = Object.freeze({
    playtesters: 'playtesters',
    supporters: 'supporters',
    everyone: 'everyone'
});

// the configured level; anything unknown is the narrowest
function botAccessLevel(configService) {
    const level = configService.getValue('botAccess');

    return Object.values(BotAccess).includes(level) ? level : BotAccess.playtesters;
}

function canPlayBot(user, level) {
    if (!user) {
        return false;
    }

    const permissions = user.permissions || {};
    if (permissions.playtester || level === BotAccess.everyone) {
        return true;
    }

    return level === BotAccess.supporters && !!permissions.isSupporter;
}

module.exports = { BotAccess, botAccessLevel, canPlayBot };
