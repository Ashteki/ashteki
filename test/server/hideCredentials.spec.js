const hideCredentials = require('../../server/scripts/hideCredentials');

describe('hideCredentials', function () {
    it('hides the username and password', function () {
        expect(hideCredentials('mongodb+srv://user:secret@cluster.mongodb.net/test')).toBe(
            'mongodb+srv://<credentials>@cluster.mongodb.net/test'
        );
    });

    it('hides all of a password with unescaped characters', function () {
        expect(hideCredentials('mongodb://user:se/cr@et@host:27017/test')).toBe(
            'mongodb://<credentials>@host:27017/test'
        );
    });

    it('leaves a URL without credentials as it is', function () {
        const url = 'mongodb://127.0.0.1:27017/ashteki';
        expect(hideCredentials(url)).toBe(url);
    });
});
