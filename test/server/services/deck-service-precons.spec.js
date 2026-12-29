const fs = require('fs');
const os = require('os');
const path = require('path');

const { LegalLocations } = require('../../../server/constants');
const AshesDeckService = require('../../../server/services/AshesDeckService');
const { loadCards } = require('../../../server/services/CardDataLoader');
const { preconFiles } = require('../../../server/services/PreconDataLoader');

const fakeDb = { collection: () => ({}) };

function deck(precon_id, name, extra = {}) {
    return Object.assign(
        {
            precon_id: precon_id,
            name: name,
            phoenixborn: [{ id: 'aradel-summergaard', count: 1 }],
            dicepool: [{ magic: 'natural', count: 10 }],
            cards: [{ id: 'hammer-knight', count: 3 }],
            conjurations: []
        },
        extra
    );
}

function writeDecks(directory, contents) {
    for (const { file } of preconFiles) {
        fs.writeFileSync(path.join(directory, file), JSON.stringify(contents[file] || []));
    }
}

describe('AshesDeckService precons', function () {
    beforeAll(function () {
        this.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ashteki-decks-'));
        writeDecks(this.directory, {
            'precon-core.json': [
                deck(3, 'Third'),
                deck(1, 'First'),
                deck(99, 'Seasonal', { releaseDate: '2026-12-14', withdrawDate: '2027-01-11' }),
                deck(7, 'Held back', { restricted: true }),
                deck(8, 'No date yet', { releaseDate: null })
            ],
            'chimera.json': [
                deck(501, 'Second chimera', { mode: 'chimera' }),
                deck(500, 'First chimera', { mode: 'chimera' })
            ],
            'precon-pve.json': [deck(600, 'PvE')]
        });
    });

    afterAll(function () {
        fs.rmSync(this.directory, { recursive: true, force: true });
    });

    beforeEach(function () {
        this.now = new Date('2026-12-25T12:00:00Z');
        this.service = new AshesDeckService(null, fakeDb, {
            deckDirectory: this.directory,
            now: () => this.now
        });
    });

    it('returns a group sorted by precon_id, with its group details and _id', async function () {
        const decks = await this.service.getPreconDecks(1);

        expect(decks.map((d) => d.name)).toEqual([
            'First',
            'Third',
            'Held back',
            'No date yet',
            'Seasonal'
        ]);
        expect(decks[0]._id).toBe('1');
        expect(decks[0].precon_group).toBe(1);
        expect(decks[0].groupName).toBe('reborn');
    });

    it('returns every precon and the groups the campaign validator uses', async function () {
        const all = await this.service.getAllPreconDecks();
        const validatorPrecons = await this.service.getPrecons();

        expect(all.length).toBe(8);
        expect(validatorPrecons.map((d) => d.precon_id)).toEqual([1, 3, 7, 8, 99, 600]);
    });

    it('finds a precon by the _id the client sends, as a string or a number', async function () {
        expect((await this.service.getPreconDeckById('99')).name).toBe('Seasonal');
        expect((await this.service.getPreconDeckById(99)).name).toBe('Seasonal');
        expect(await this.service.getPreconDeckById('12345')).toBeNull();
    });

    it('returns the first chimera deck in file order', async function () {
        const chimera = await this.service.getChimeraDeck();

        expect(chimera.name).toBe('Second chimera');
    });

    it('returns copies, so the lobby adding card data does not change the cache', async function () {
        const first = await this.service.getPreconDeckById('1');
        first.cards[0].card = { name: 'Hammer Knight' };
        first.status = { legalToPlay: true };

        const second = await this.service.getPreconDeckById('1');

        expect(second.cards[0].card).toBeUndefined();
        expect(second.status).toBeUndefined();
    });

    it('restricts a seasonal deck before its release date', async function () {
        this.now = new Date('2026-12-13T23:59:59Z');

        expect((await this.service.getPreconDeckById('99')).restricted).toBe(true);
    });

    it('releases a seasonal deck from midnight UTC on its release date', async function () {
        this.now = new Date('2026-12-14T00:00:00Z');

        expect((await this.service.getPreconDeckById('99')).restricted).toBe(false);
    });

    it('restricts a seasonal deck again from its withdraw date', async function () {
        this.now = new Date('2027-01-10T23:59:59Z');
        expect((await this.service.getPreconDeckById('99')).restricted).toBe(false);

        this.now = new Date('2027-01-11T00:00:00Z');
        expect((await this.service.getPreconDeckById('99')).restricted).toBe(true);
    });

    it('keeps decks restricted by hand or with no release date yet', async function () {
        const decks = await this.service.getPreconDecks(1);
        const restricted = decks.filter((d) => d.restricted).map((d) => d.name);

        expect(restricted).toEqual(['Held back', 'No date yet']);
    });

    it('never picks a restricted deck when choosing a precon at random', async function () {
        this.now = new Date('2026-12-01T00:00:00Z');
        spyOn(Math, 'random').and.returnValues(0, 0.99);

        const low = await this.service.getRandomChoice({ username: 'test' }, 1);
        const high = await this.service.getRandomChoice({ username: 'test' }, 1);

        expect([low.name, high.name]).toEqual(['First', 'Third']);
    });

    it('refuses precon files that share a precon_id', async function () {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ashteki-decks-dup-'));
        writeDecks(directory, {
            'precon-core.json': [deck(1, 'Core')],
            'chimera.json': [deck(1, 'Chimera', { mode: 'chimera' })]
        });
        const service = new AshesDeckService(null, fakeDb, { deckDirectory: directory });

        await expectAsync(service.getAllPreconDecks()).toBeRejectedWithError(
            /precon_id 1 is in both/
        );
        fs.rmSync(directory, { recursive: true, force: true });
    });

    describe('with the real data/decks files', function () {
        beforeEach(function () {
            this.service = new AshesDeckService(null, fakeDb, { now: () => this.now });
        });

        it('loads every precon file', async function () {
            const all = await this.service.getAllPreconDecks();
            const groups = all
                .map((d) => d.groupName)
                .filter((name, i, names) => names.indexOf(name) === i);

            expect(groups.length).toBe(preconFiles.length);
            expect((await this.service.getDragonbornDeck()).mode).toBe('dragonborn');
        });

        it('has Desrya as a premium Dragonborn, hidden until she has a release date', async function () {
            const desrya = await this.service.getPreconDeckById('503');

            expect(desrya.mode).toBe('dragonborn');
            expect(desrya.premium).toBe(true);
            expect(desrya.restricted).toBe(true);
        });

        it('has only known cards in the Dragonborn decks, with 18 aspects in each', async function () {
            const cards = new Map(loadCards().map((card) => [card.stub, card]));
            const decks = (await this.service.getAllPreconDecks()).filter(
                (d) => d.mode === 'dragonborn'
            );

            expect(decks.map((d) => d.name)).toEqual(['Scatha Kalani', 'Indiri Aldair', 'Desrya']);
            for (const deck of decks) {
                const aspects = deck.cards.map((c) => cards.get(c.id)?.type);
                expect(aspects).toEqual(Array(6).fill('Aspect'));
                expect(deck.cards.reduce((total, c) => total + c.count, 0)).toBe(18);
                const others = [
                    ...deck.phoenixborn,
                    ...deck.ultimate,
                    ...deck.behaviour,
                    ...deck.conjurations
                ];
                expect(others.filter((c) => !cards.has(c.id))).toEqual([]);
            }
        });

        // a conjuration in the draw pile can't go to hand, so it stays on top and wastes draws
        it('has no conjurations or unknown cards in any main deck', async function () {
            const types = new Map(loadCards().map((card) => [card.stub, card.type]));
            const wrong = (await this.service.getAllPreconDecks()).flatMap((d) =>
                d.cards
                    .filter((c) => !LegalLocations[types.get(c.id)]?.includes('hand'))
                    .map((c) => `${d.name}: ${c.id}`)
            );

            expect(wrong).toEqual([]);
        });

        it('shows the Kevin deck only from 14 December 2026 to 10 January 2027', async function () {
            const kevinRestrictedOn = async (date) => {
                this.now = new Date(date);
                return (await this.service.getPreconDeckById('99')).restricted;
            };

            expect(await kevinRestrictedOn('2026-12-13T12:00:00Z')).toBe(true);
            expect(await kevinRestrictedOn('2026-12-14T00:00:00Z')).toBe(false);
            expect(await kevinRestrictedOn('2027-01-10T23:59:59Z')).toBe(false);
            expect(await kevinRestrictedOn('2027-01-11T00:00:00Z')).toBe(true);
        });
    });
});
