describe('client canPlayBot', function () {
    let canPlayBot;

    beforeAll(async function () {
        ({ canPlayBot } = await import('../../client/botAccess.mjs'));
    });

    it('shows the bot only to playtesters until the lobby says otherwise', function () {
        expect(canPlayBot({ permissions: { playtester: true } }, undefined)).toBe(true);
        expect(canPlayBot({ permissions: { isSupporter: true } }, undefined)).toBe(false);
    });

    it('shows it to supporters when set to supporters', function () {
        expect(canPlayBot({ permissions: { isSupporter: true } }, 'supporters')).toBe(true);
        expect(canPlayBot({ permissions: {} }, 'supporters')).toBe(false);
    });

    it('shows it to anyone logged in when set to everyone', function () {
        expect(canPlayBot({ permissions: {} }, 'everyone')).toBe(true);
        expect(canPlayBot(undefined, 'everyone')).toBe(false);
    });
});
