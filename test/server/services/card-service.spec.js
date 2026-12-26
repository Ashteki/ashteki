const fs = require('fs');
const os = require('os');
const path = require('path');

const AshesCardService = require('../../../server/services/AshesCardService');

const fakeDb = { collection: () => ({}) };

function writePack(directory, file, pack) {
    fs.writeFileSync(path.join(directory, file), JSON.stringify(pack));
}

describe('AshesCardService', function () {
    beforeAll(function () {
        this.directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ashteki-cards-'));

        writePack(this.directory, 'core.json', {
            results: [
                { name: 'Aradel Summergaard', stub: 'aradel-summergaard', type: 'Phoenixborn' },
                {
                    name: 'Hammer Knight',
                    stub: 'hammer-knight',
                    type: 'Ally',
                    pack_code: 'core',
                    magicCost: { 'natural:class': 1, basic: 1 },
                    effectMagicCost: { 'charm:class': 1 }
                },
                {
                    name: 'Farewell',
                    stub: 'farewell',
                    type: 'Action Spell',
                    cost: ['[[main]]', '[[side]]', 'X [[charm:class]]']
                },
                { name: 'Held Back', stub: 'held-back', type: 'Ally', restricted: true }
            ]
        });
        writePack(this.directory, 'future.json', {
            releaseDate: '2027-01-15',
            results: [{ name: 'Future Card', stub: 'future-card', type: 'Ally' }]
        });
        writePack(this.directory, 'no-date.json', {
            releaseDate: null,
            results: [{ name: 'Undated Card', stub: 'undated-card', type: 'Ally' }]
        });
        writePack(this.directory, 'chimera.json', {
            deckType: 'chimera',
            results: [
                {
                    name: 'Hammer Knight',
                    stub: 'hammer-knight-chimera',
                    type: 'Ally',
                    pack_code: 'chm'
                }
            ]
        });
        fs.writeFileSync(path.join(this.directory, 'notes.txt'), 'not a pack');
    });

    afterAll(function () {
        fs.rmSync(this.directory, { recursive: true, force: true });
    });

    beforeEach(function () {
        this.now = new Date('2027-01-14T23:59:59Z');
        this.service = new AshesCardService(null, fakeDb, {
            cardDirectory: this.directory,
            now: () => this.now
        });
    });

    it('loads every card from the pack files, keyed by stub', async function () {
        const cards = await this.service.getAllCards();

        expect(Object.keys(cards).sort()).toEqual([
            'aradel-summergaard',
            'farewell',
            'future-card',
            'hammer-knight',
            'hammer-knight-chimera',
            'held-back',
            'undated-card'
        ]);
        expect(cards['hammer-knight-chimera'].deckType).toBe('chimera');
    });

    it('adds the pack code to names that more than one card shares', async function () {
        const cards = await this.service.getAllCards({ shortForm: true });

        expect(cards['hammer-knight'].name).toBe('Hammer Knight (core)');
        expect(cards['hammer-knight-chimera'].name).toBe('Hammer Knight (chm)');
        expect(cards['aradel-summergaard'].name).toBe('Aradel Summergaard');
    });

    it("gives each card's magic costs, for the deck editor's dice", async function () {
        const cards = await this.service.getAllCards({ shortForm: true });

        expect(cards['hammer-knight'].magicCost).toEqual({ 'natural:class': 1, basic: 1 });
        expect(cards['hammer-knight'].effectMagicCost).toEqual({ 'charm:class': 1 });
        expect(cards['hammer-knight'].xCost).toBe(false);
        expect(cards['farewell'].xCost).toBe(true);
    });

    it('restricts cards in a pack before its release date', async function () {
        const cards = await this.service.getAllCards({ shortForm: true });

        expect(cards['future-card'].restricted).toBe(true);
        expect(cards['aradel-summergaard'].restricted).toBe(false);
    });

    it('releases a pack at midnight UTC on its release date without reloading', async function () {
        await this.service.getAllCards();
        this.now = new Date('2027-01-15T00:00:00Z');

        const shortCards = await this.service.getAllCards({ shortForm: true });
        const fullCards = await this.service.getAllCards();

        expect(shortCards['future-card'].restricted).toBe(false);
        expect(fullCards['future-card'].restricted).toBe(false);
    });

    it('keeps a pack with a null release date restricted', async function () {
        this.now = new Date('2100-01-01T00:00:00Z');

        const cards = await this.service.getAllCards({ shortForm: true });

        expect(cards['undated-card'].restricted).toBe(true);
    });

    it('still honours restricted on a single card', async function () {
        this.now = new Date('2100-01-01T00:00:00Z');

        const cards = await this.service.getAllCards({ shortForm: true });

        expect(cards['held-back'].restricted).toBe(true);
    });

    it('does not change its cached cards when a caller changes a card', async function () {
        const first = await this.service.getAllCards();
        first['aradel-summergaard'].restricted = true;
        first['aradel-summergaard'].isChained = true;

        const second = await this.service.getAllCards();

        expect(second['aradel-summergaard'].restricted).toBe(false);
        expect(second['aradel-summergaard'].isChained).toBeUndefined();
    });

    it('loads the real data/cards files', async function () {
        const service = new AshesCardService(null, fakeDb);

        const cards = await service.getAllCards({ shortForm: true });

        expect(cards['aradel-summergaard'].type).toBe('Phoenixborn');
        expect(cards['tash-cantasita']).toBeDefined();
        expect(cards['meteor'].isChained).toBe(true);
    });
});
