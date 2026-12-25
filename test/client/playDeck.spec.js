describe('playDeckAction', function () {
    let playDeckAction;

    beforeAll(async function () {
        ({ playDeckAction } = await import('../../client/playDeck.mjs'));
    });

    const game = (overrides) => ({
        started: false,
        gameFormat: 'constructed',
        players: { alice: {} },
        ...overrides
    });

    it('waits until the player is in a game that has not started', function () {
        expect(playDeckAction(undefined, 'alice')).toBe('wait');
        expect(playDeckAction(game({ started: true }), 'alice')).toBe('wait');
        expect(playDeckAction(game(), undefined)).toBe('wait');
    });

    it('waits while they only watch a game', function () {
        expect(playDeckAction(game({ players: { bob: {} } }), 'alice')).toBe('wait');
    });

    it('selects the deck in formats played with any deck, solo ones too', function () {
        for (const gameFormat of ['constructed', 'hl2pvp', 'standard', 'survival']) {
            expect(playDeckAction(game({ gameFormat }), 'alice')).toBe('select');
        }
    });

    it('refuses formats with their own decks', function () {
        for (const gameFormat of ['precon', 'coaloff', 'onecollection']) {
            expect(playDeckAction(game({ gameFormat }), 'alice')).toBe('refuse');
        }
    });
});
