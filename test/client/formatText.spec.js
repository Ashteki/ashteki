describe('formatText', function () {
    let formatText;

    beforeAll(async function () {
        ({ formatText } = await import('../../client/formatText.mjs'));
    });

    it('fills in placeholders from the values', function () {
        expect(formatText('Choose {{amount}} cards', { amount: 2 })).toBe('Choose 2 cards');
        expect(
            formatText('{{player}} would like a rematch{{swap}}. Allow?', {
                player: 'bob',
                swap: ''
            })
        ).toBe('bob would like a rematch. Allow?');
    });

    it('fills in a placeholder each time it appears', function () {
        expect(formatText('{{a}} and {{ a }}', { a: 'x' })).toBe('x and x');
    });

    it('fills in zero', function () {
        expect(formatText('{{users}} spectators', { users: 0 })).toBe('0 spectators');
    });

    it('leaves placeholders without a value', function () {
        expect(formatText('Choose {{amount}} cards', {})).toBe('Choose {{amount}} cards');
    });

    it('returns the text unchanged without values', function () {
        expect(formatText('Done')).toBe('Done');
        expect(formatText('{{card}}')).toBe('{{card}}');
    });

    it('returns an empty string for missing text', function () {
        expect(formatText(undefined, { a: 1 })).toBe('');
        expect(formatText(null)).toBe('');
    });
});
