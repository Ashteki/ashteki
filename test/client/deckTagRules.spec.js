describe('deck tags', function () {
    let tags;
    let reducer;

    beforeAll(async function () {
        tags = await import('../../client/Components/Decks/deckTagRules.mjs');
        ({ default: reducer } = await import('../../client/redux/reducers/cards.mjs'));
    });

    const counts = { total: 5, untagged: 2, favourites: 1, tags: [{ name: 'Testing', count: 3 }] };

    describe('choiceFilters', function () {
        it('filters by nothing for all decks', function () {
            expect(tags.choiceFilters(tags.AllDecks)).toEqual([
                { name: 'favourite', value: false },
                { name: 'tag', value: '' },
                { name: 'untagged', value: false }
            ]);
        });

        it('filters by favourite, a tag, or no tags', function () {
            expect(tags.choiceFilters(tags.Favourites)[0]).toEqual({
                name: 'favourite',
                value: true
            });
            expect(tags.choiceFilters(tags.tagChoice('Testing'))[1]).toEqual({
                name: 'tag',
                value: 'Testing'
            });
            expect(tags.choiceFilters(tags.Untagged)[2]).toEqual({ name: 'untagged', value: true });
        });

        it('treats a tag named like a choice as a tag', function () {
            expect(tags.choiceFilters(tags.tagChoice('favourites'))).toEqual([
                { name: 'favourite', value: false },
                { name: 'tag', value: 'favourites' },
                { name: 'untagged', value: false }
            ]);
        });
    });

    describe('validChoice', function () {
        it('keeps a tag some deck has, favourites and untagged', function () {
            expect(tags.validChoice(tags.tagChoice('Testing'), counts)).toBe('tag:Testing');
            expect(tags.validChoice(tags.Favourites, counts)).toBe(tags.Favourites);
            expect(tags.validChoice(tags.Untagged, counts)).toBe(tags.Untagged);
        });

        it('shows all decks for a tag no deck has, or a remembered choice that makes no sense', function () {
            expect(tags.validChoice(tags.tagChoice('Gone'), counts)).toBe(tags.AllDecks);
            expect(tags.validChoice('nonsense', counts)).toBe(tags.AllDecks);
            expect(tags.validChoice(null, counts)).toBe(tags.AllDecks);
        });
    });

    describe('addTag and removeTag', function () {
        it('adds a cleaned tag', function () {
            expect(tags.addTag(['A'], '  Store   champs ')).toEqual(['A', 'Store champs']);
        });

        it('uses the spelling of a tag the user already has', function () {
            expect(tags.addTag([], 'testing', ['Testing'])).toEqual(['Testing']);
        });

        it('leaves the tags as they are for a blank, a repeat, or a deck with 20', function () {
            const deckTags = ['Testing'];
            expect(tags.addTag(deckTags, '   ')).toBe(deckTags);
            expect(tags.addTag(deckTags, 'TESTING')).toBe(deckTags);

            const full = Array.from({ length: 20 }, (_, i) => `t${i}`);
            expect(tags.addTag(full, 'one more')).toBe(full);
        });

        it('removes a tag', function () {
            expect(tags.removeTag(['A', 'B'], 'A')).toEqual(['B']);
        });
    });

    describe('matchTags', function () {
        it('finds tags containing the typed text, ignoring case', function () {
            expect(tags.matchTags(['Tournament', 'Testing', 'Casual'], '')).toEqual({
                matches: ['Tournament', 'Testing', 'Casual'],
                isNew: false
            });
            expect(tags.matchTags(['Tournament', 'Testing', 'Casual'], 'T')).toEqual({
                matches: ['Tournament', 'Testing'],
                isNew: true
            });
            expect(tags.matchTags(['Tournament', 'Testing'], 'tour')).toEqual({
                matches: ['Tournament'],
                isNew: true
            });
        });

        it('offers no new tag for nothing typed, or a tag that exists', function () {
            expect(tags.matchTags(['Testing'], '  ').isNew).toBeFalse();
            expect(tags.matchTags(['Testing'], 'testing ').isNew).toBeFalse();
        });
    });

    it('gives a tag the same colour whatever its case', function () {
        expect(tags.tagColour('Testing')).toBe(tags.tagColour('testing'));
        expect(tags.tagColour('Testing')).toMatch(/^#[0-9a-f]{6}$/);
    });

    describe('in the cards reducer', function () {
        const deck = (id) => ({
            _id: id,
            name: id,
            phoenixborn: [],
            cards: [],
            conjurations: [],
            dicepool: []
        });

        it('keeps the tag counts', function () {
            const state = reducer(undefined, {
                type: 'DECK_TAGS_RECEIVED',
                response: { success: true, ...counts }
            });

            expect(state.deckTags).toEqual(counts);
        });

        it("changes a deck's tags in the list and as the selected deck", function () {
            let state = reducer(undefined, {
                type: 'DECKS_RECEIVED',
                response: { decks: [deck('a'), deck('b')], numDecks: 2 }
            });
            state = reducer(state, {
                type: 'DECK_TAGS_SET',
                response: { deckId: 'a', tags: ['Testing'] }
            });

            expect(state.decks[0].tags).toEqual(['Testing']);
            expect(state.decks[1].tags).toBeUndefined();
            expect(state.selectedDeck.tags).toEqual(['Testing']);
        });
    });
});
