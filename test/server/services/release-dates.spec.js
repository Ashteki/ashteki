const { isRestricted } = require('../../../server/services/ReleaseDates');

describe('ReleaseDates isRestricted', function () {
    const now = new Date('2027-01-15T00:00:00Z');

    it('is false with no dates and no flag', function () {
        expect(isRestricted({}, now)).toBe(false);
        expect(isRestricted({ releaseDate: undefined, withdrawDate: undefined }, now)).toBe(false);
    });

    it('is true when restricted is set by hand', function () {
        expect(isRestricted({ restricted: true, releaseDate: '2020-01-01' }, now)).toBe(true);
    });

    it('is true before the release date and false from midnight UTC on it', function () {
        expect(isRestricted({ releaseDate: '2027-01-16' }, now)).toBe(true);
        expect(isRestricted({ releaseDate: '2027-01-15' }, now)).toBe(false);
    });

    it('treats a null or unreadable release date as no date yet', function () {
        expect(isRestricted({ releaseDate: null }, now)).toBe(true);
        expect(isRestricted({ releaseDate: 'soon' }, now)).toBe(true);
    });

    it('is true from midnight UTC on the withdraw date', function () {
        expect(isRestricted({ withdrawDate: '2027-01-16' }, now)).toBe(false);
        expect(isRestricted({ withdrawDate: '2027-01-15' }, now)).toBe(true);
        expect(isRestricted({ withdrawDate: null }, now)).toBe(false);
    });
});
