describe('cardFilter', function () {
    let filterCards;

    beforeAll(async function () {
        ({ filterCards } = await import('../../client/cardFilter.mjs'));
    });

    const cards = [
        { name: 'Molten Gold', stub: 'molten-gold', type: 'Action Spell', dice: ['natural'] },
        { name: 'Hammer Knight', stub: 'hammer-knight', type: 'Ally', dice: ['natural'] },
        {
            name: 'Summon Iron Rhino',
            stub: 'summon-iron-rhino',
            type: 'Ready Spell',
            dice: ['basic']
        },
        { name: 'Iron Rhino', stub: 'iron-rhino', type: 'Conjuration' },
        { name: 'Shifting Mist', stub: 'shifting-mist', type: 'Conjured Alteration Spell' },
        { name: 'Aradel Summergaard', stub: 'aradel-summergaard', type: 'Phoenixborn' },
        {
            name: 'Chant of Revenge',
            stub: 'chant-of-revenge',
            type: 'Action Spell',
            dice: ['ceremonial', 'charm']
        },
        { name: 'Secret', stub: 'secret', type: 'Ally', dice: ['time'], restricted: true },
        { name: 'Rampage', stub: 'rampage', type: 'Aspect', deckType: 'chimera' }
    ];

    const names = (filter) => filterCards(cards, filter).map((c) => c.name);

    it('shows the unrestricted cards of the deck type with no filters', function () {
        expect(names({})).toEqual([
            'Molten Gold',
            'Hammer Knight',
            'Summon Iron Rhino',
            'Iron Rhino',
            'Shifting Mist',
            'Aradel Summergaard',
            'Chant of Revenge'
        ]);
        expect(names({ deckType: 'chimera' })).toEqual(['Rampage']);
    });

    it('shows restricted cards when asked to', function () {
        expect(names({ includeRestricted: true, types: ['Ally'] })).toEqual([
            'Hammer Knight',
            'Secret'
        ]);
    });

    it('shows cards with any of the selected magics', function () {
        expect(names({ magics: ['natural'] })).toEqual(['Molten Gold', 'Hammer Knight']);
        expect(names({ magics: ['charm', 'basic'] })).toEqual([
            'Summon Iron Rhino',
            'Chant of Revenge'
        ]);
    });

    it('shows a card with a parallel cost for either of its magics', function () {
        const parallel = [
            { name: 'Sympathy Pain', stub: 'sympathy-pain', altDice: ['charm', 'sympathy'] },
            {
                name: 'Hollow',
                stub: 'hollow',
                dice: ['illusion'],
                altDice: ['illusion', 'sympathy']
            }
        ];
        const found = (magic) => filterCards(parallel, { magics: [magic] }).map((c) => c.name);

        expect(found('charm')).toEqual(['Sympathy Pain']);
        expect(found('illusion')).toEqual(['Hollow']);
        expect(found('sympathy')).toEqual(['Sympathy Pain', 'Hollow']);
        expect(found('time')).toEqual([]);
    });

    it('shows cards of any of the selected types, conjured alterations as conjurations', function () {
        expect(names({ types: ['Ally'] })).toEqual(['Hammer Knight']);
        expect(names({ types: ['Conjuration', 'Phoenixborn'] })).toEqual([
            'Iron Rhino',
            'Shifting Mist',
            'Aradel Summergaard'
        ]);
    });

    it('combines the filters and the search', function () {
        expect(names({ magics: ['natural'], types: ['Action Spell'] })).toEqual(['Molten Gold']);
        expect(names({ searchText: ' iron ', types: ['Conjuration'] })).toEqual(['Iron Rhino']);
    });
});
