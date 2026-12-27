describe('deck access', function () {
    const player = { permissions: {} };
    const playtester = { permissions: { playtester: true } };
    const deckManager = { permissions: { canVerifyDecks: true } };
    const supporter = { permissions: { isSupporter: true } };
    const pledged = { patreon: 2, permissions: {} };
    const free = { name: 'free' };
    const premium = { name: 'premium', premium: true };
    const unreleased = { name: 'unreleased', premium: true, restricted: true };

    beforeAll(async function () {
        Object.assign(this, await import('../../client/deckAccess.mjs'));
    });

    it('shows restricted decks to playtesters only', function () {
        const decks = [free, premium, unreleased];
        expect(this.visibleDecks(decks, playtester)).toEqual(decks);
        for (const user of [player, deckManager, supporter, pledged, undefined, null]) {
            expect(this.visibleDecks(decks, user)).toEqual([free, premium]);
        }
    });

    it('copes with decks that have not loaded', function () {
        expect(this.visibleDecks(undefined, player)).toBeUndefined();
        expect(this.visibleDecks(undefined, playtester)).toBeUndefined();
    });

    it('locks premium decks for all but supporters', function () {
        for (const user of [player, playtester, deckManager, undefined, null]) {
            expect(this.isPremiumLocked(premium, user)).toBe(true);
            expect(this.isPremiumLocked(free, user)).toBe(false);
        }
        for (const user of [supporter, pledged]) {
            expect(this.isPremiumLocked(premium, user)).toBe(false);
        }
    });

    it('lets playtesters use a premium deck while it is restricted', function () {
        expect(this.isPremiumLocked(unreleased, playtester)).toBe(false);
        expect(this.isPremiumLocked(unreleased, deckManager)).toBe(true);
        expect(this.isPremiumLocked(unreleased, player)).toBe(true);
    });

    it('has the same pledged status as the client', function () {
        const source = require('fs').readFileSync(
            require('path').join(__dirname, '../../client/types/patreon.js'),
            'utf8'
        );
        expect(source).toContain('Pledged: 2');
    });
});
