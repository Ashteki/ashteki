const extractCardName = require('../../server/services/CardNameExtractor');

describe('CardNameExtractor', function () {
    it('preserves card names containing "to"', function () {
        expect(extractCardName('Take to the Skies')).toBe('Take to the Skies');
        expect(extractCardName('Return to Soil')).toBe('Return to Soil');
    });

    it('knows the cards of every pack', function () {
        expect(extractCardName('Affront to the Phoenix')).toBe('Affront to the Phoenix');
    });

    it('preserves card names containing "and"', function () {
        expect(extractCardName('Give and Take')).toBe('Give and Take');
    });

    it('removes upgrade attachment text', function () {
        expect(extractCardName('Anchornaut attaching it to Phoenixborn')).toBe('Anchornaut');
    });

    it('removes discarded upgrade text', function () {
        expect(extractCardName('Bone Crow and it is discarded')).toBe('Bone Crow');
    });

    it('removes card ability targeting text', function () {
        expect(extractCardName('Angelic Rescue to prevent all damage')).toBe('Angelic Rescue');
    });
});
