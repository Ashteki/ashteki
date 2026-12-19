// Mirrors server/botAccess.js: whether the lobby shows this user the bot. The lobby sends the
// level ('botaccess'); until it has, only playtesters see it. A Patreon pledge is in
// permissions.isSupporter, which checkauth keeps in step with it.
export function canPlayBot(user, level) {
    if (!user) {
        return false;
    }

    const permissions = user.permissions || {};
    if (permissions.playtester || level === 'everyone') {
        return true;
    }

    return level === 'supporters' && !!permissions.isSupporter;
}
