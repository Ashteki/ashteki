const { version, isClientOutOfDate } = require('../../server/version');

describe('version', function () {
    it('is a string', function () {
        expect(typeof version).toBe('string');
    });

    describe('isClientOutOfDate', function () {
        it('is false when the versions match', function () {
            expect(isClientOutOfDate('abc1234', 'abc1234')).toBe(false);
        });

        it('is true when the versions differ', function () {
            expect(isClientOutOfDate('abc1234', 'def5678')).toBe(true);
        });

        it('is false when the server version is unknown', function () {
            expect(isClientOutOfDate('', 'def5678')).toBe(false);
        });

        it('is false when the client sends no version', function () {
            expect(isClientOutOfDate('abc1234', undefined)).toBe(false);
            expect(isClientOutOfDate('abc1234', '')).toBe(false);
        });
    });
});
