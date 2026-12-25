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

    it('selects a precon where its group can be played', function () {
        const action = (gameFormat, group) => playDeckAction(game({ gameFormat }), 'alice', group);

        for (const group of ['ascendancy', 'reborn', 'pve']) {
            expect(action('precon', group)).toBe('select');
            expect(action('constructed', group)).toBe('select');
            expect(action('onecollection', group)).toBe('refuse');
        }
        for (const group of ['aparty', 'dualduel', 'firstadventure']) {
            expect(action('constructed', group)).toBe('select');
            expect(action('standard', group)).toBe('select');
            expect(action('precon', group)).toBe('refuse');
        }
        expect(action('onecollection', 'onecollection')).toBe('select');
        expect(action('survival', 'onecollection')).toBe('select');
        expect(action('constructed', 'onecollection')).toBe('refuse');
    });
});
