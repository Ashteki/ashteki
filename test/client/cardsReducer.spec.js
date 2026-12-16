describe('cards reducer', function () {
    let reducer;

    beforeAll(async function () {
        ({ default: reducer } = await import('../../client/redux/reducers/cards.mjs'));
    });

    const cardsById = {
        'aradel-summergaard': {
            stub: 'aradel-summergaard',
            name: 'Aradel Summergaard',
            type: 'Phoenixborn'
        },
        'molten-gold': { stub: 'molten-gold', name: 'Molten Gold', type: 'Action Spell' }
    };

    const storedDeck = (id, fields = {}) => ({
        _id: id,
        name: 'Deck ' + id,
        phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
        cards: [{ id: 'molten-gold', count: 3 }],
        conjurations: [],
        dicepool: [],
        ...fields
    });

    const apply = (...actions) => actions.reduce(reducer, undefined);
    const withCards = { type: 'RECEIVE_CARDS', response: { cards: cardsById } };
    const decksReceived = (decks) => ({
        type: 'DECKS_RECEIVED',
        response: { decks, numDecks: decks.length }
    });

    it('hydrates received decks and selects the first', function () {
        const state = apply(withCards, decksReceived([storedDeck('a'), storedDeck('b')]));

        expect(state.numDecks).toBe(2);
        expect(state.decks[0].cards[0].card.name).toBe('Molten Gold');
        expect(state.decks[0].status.cardCount).toBe(3);
        expect(state.selectedDeck._id).toBe('a');
    });

    it('does not change the decks it was given', function () {
        const deck = storedDeck('a');
        apply(withCards, decksReceived([deck]));

        expect(deck.cards[0].card).toBeUndefined();
        expect(deck.status).toBeUndefined();
    });

    it('hydrates decks that arrived before the card data, and the selected deck, when it arrives', function () {
        const before = apply(decksReceived([storedDeck('a')]));
        expect(before.decks[0].status).toEqual({});

        const after = reducer(before, withCards);

        expect(after.decks[0].cards[0].card.name).toBe('Molten Gold');
        expect(after.selectedDeck.cards[0].card.name).toBe('Molten Gold');
        expect(before.decks[0].status).toEqual({});
    });

    it('sorts precon decks into their groups', function () {
        const state = apply(withCards, {
            type: 'PRECON_DECKS_LOADED',
            response: {
                decks: [
                    storedDeck('1', { groupName: 'reborn' }),
                    storedDeck('2', { groupName: 'aparty' }),
                    storedDeck('3', { groupName: 'reborn' })
                ]
            }
        });

        expect(state.standaloneDecks.map((d) => d._id)).toEqual(['1', '3']);
        expect(state.adventuringPartyDecks.map((d) => d._id)).toEqual(['2']);
        expect(state.dragonbornDecks).toEqual([]);
        expect(state.standaloneDecks[0].status.cardCount).toBe(3);
    });

    it('marks a favourite in the list and the selected deck, leaving the old state alone', function () {
        const before = apply(withCards, decksReceived([storedDeck('a'), storedDeck('b')]));
        const after = reducer(before, {
            type: 'DECK_FAVED',
            response: { deckId: 'a', isFave: true }
        });

        expect(after.decks[0].favourite).toBe(true);
        expect(after.selectedDeck.favourite).toBe(true);
        expect(after.decks[1]).toBe(before.decks[1]);
        expect(before.decks[0].favourite).toBeUndefined();
    });

    it('records a linked deck', function () {
        const state = apply(withCards, decksReceived([storedDeck('a')]), {
            type: 'DECK_LINKED',
            response: { deckId: 'a', ashesLiveUuid: 'uuid' }
        });

        expect(state.decks[0].ashesLiveUuid).toBe('uuid');
        expect(state.selectedDeck.ashesLiveUuid).toBe('uuid');
    });

    it('ignores a link or favourite for a deck it does not have', function () {
        const before = apply(withCards, decksReceived([storedDeck('a')]));

        expect(() =>
            reducer(before, { type: 'DECK_FAVED', response: { deckId: 'zz', isFave: true } })
        ).not.toThrow();
    });

    it('adds a duplicated deck to the right list and selects it', function () {
        const state = apply(
            withCards,
            decksReceived([storedDeck('a')]),
            { type: 'DECK_DUPLICATED', response: { deck: storedDeck('b') } },
            { type: 'DECK_DUPLICATED', response: { deck: storedDeck('c', { mode: 'chimera' }) } }
        );

        expect(state.decks.map((d) => d._id)).toEqual(['b', 'a']);
        expect(state.myChimeraDecks.map((d) => d._id)).toEqual(['c']);
        expect(state.selectedDeck._id).toBe('c');
        expect(state.selectedDeck.status.cardCount).toBe(3);
    });

    it('adds an imported deck and selects it', function () {
        const state = apply(withCards, decksReceived([storedDeck('a')]), {
            type: 'DECK_IMPORTED',
            response: { deck: storedDeck('b') }
        });

        expect(state.decks.map((d) => d._id)).toEqual(['b', 'a']);
        expect(state.selectedDeck._id).toBe('b');
    });

    it('removes a deleted deck and selects the first left in its list', function () {
        const state = apply(
            withCards,
            decksReceived([storedDeck('a'), storedDeck('b')]),
            {
                type: 'CHIMERA_DECKS_RECEIVED',
                response: { decks: [storedDeck('c'), storedDeck('d')], numDecks: 2 }
            },
            { type: 'DECK_DELETED', response: { deckId: 'c' } }
        );

        expect(state.myChimeraDecks.map((d) => d._id)).toEqual(['d']);
        expect(state.decks.map((d) => d._id)).toEqual(['a', 'b']);
        expect(state.selectedDeck._id).toBe('d');
    });

    it('moves a saved deck to the top of its list and selects it', function () {
        const state = apply(withCards, decksReceived([storedDeck('a'), storedDeck('b')]), {
            type: 'DECK_SAVED',
            response: { deck: storedDeck('b', { name: 'Renamed' }) }
        });

        expect(state.decks.map((d) => d._id)).toEqual(['b', 'a']);
        expect(state.decks[0].name).toBe('Renamed');
        expect(state.selectedDeck.name).toBe('Renamed');
        expect(state.selectedDeck.status.cardCount).toBe(3);
    });

    it('adds a new saved chimera deck to the chimera list', function () {
        const state = apply(withCards, decksReceived([storedDeck('a')]), {
            type: 'DECK_SAVED',
            response: { deck: storedDeck('c', { mode: 'chimera' }) }
        });

        expect(state.myChimeraDecks.map((d) => d._id)).toEqual(['c']);
        expect(state.decks.map((d) => d._id)).toEqual(['a']);
        expect(state.selectedDeck._id).toBe('c');
    });

    it('clears the user deck lists when a save returns no deck', function () {
        const state = apply(withCards, decksReceived([storedDeck('a')]), {
            type: 'DECK_SAVED',
            response: {}
        });

        expect(state.decks).toEqual([]);
        expect(state.myChimeraDecks).toEqual([]);
    });

    it('selects a deck, hydrating it', function () {
        const state = apply(withCards, { type: 'SELECT_DECK', deck: storedDeck('x') });

        expect(state.selectedDeck.cards[0].card.name).toBe('Molten Gold');
    });

    it('flips deckReload when a deck is resynced', function () {
        const once = apply({ type: 'DECK_RESYNCED', response: {} });

        expect(once.deckReload).toBe(true);
        expect(reducer(once, { type: 'DECK_RESYNCED', response: {} }).deckReload).toBe(false);
    });
});
