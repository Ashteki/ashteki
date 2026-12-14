describe('apiRequest', function () {
    let apiRequest, setForbiddenHandler, toQueryString;
    let realFetch;

    function jsonResponse(body, status = 200) {
        return new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
    }

    beforeAll(async function () {
        ({ apiRequest, setForbiddenHandler, toQueryString } = await import(
            '../../client/redux/middleware/apiRequest.mjs'
        ));
    });

    beforeEach(function () {
        realFetch = global.fetch;
        this.fetch = global.fetch = jasmine
            .createSpy('fetch')
            .and.callFake(async () => jsonResponse({ success: true }));
    });

    afterEach(function () {
        global.fetch = realFetch;
        setForbiddenHandler(null);
    });

    describe('toQueryString', function () {
        it('encodes keys and values, and sends null and undefined as empty values', function () {
            expect(
                toQueryString({ tag: 'a&b c', months: 3, pairings: undefined, solo: false })
            ).toBe('tag=a%26b%20c&months=3&pairings=&solo=false');
        });

        it('encodes arrays and nested objects with brackets, as jQuery.param did', function () {
            const query = toQueryString({
                page: 1,
                filter: [
                    { name: 'pb', value: 'aradel-summergaard' },
                    { name: 'favourite', value: true }
                ],
                tags: ['a', 'b'],
                sort: { col: 'name', dir: 'asc' }
            });

            expect(decodeURIComponent(query)).toBe(
                'page=1' +
                    '&filter[0][name]=pb&filter[0][value]=aradel-summergaard' +
                    '&filter[1][name]=favourite&filter[1][value]=true' +
                    '&tags[]=a&tags[]=b' +
                    '&sort[col]=name&sort[dir]=asc'
            );
        });

        it('builds a query that the server parses back into the deck filter', function () {
            const qs = require('qs');
            const filter = [
                { name: 'pb', value: 'aradel-summergaard' },
                { name: 'name', value: 'a&b' },
                { name: 'favourite', value: false }
            ];

            expect(qs.parse(toQueryString({ pageSize: 10, filter })).filter).toEqual([
                { name: 'pb', value: 'aradel-summergaard' },
                { name: 'name', value: 'a&b' },
                { name: 'favourite', value: 'false' }
            ]);
        });
    });

    describe('building the request', function () {
        it('defaults to GET and sends the X-Requested-With header the server checks', async function () {
            await apiRequest('/api/cards');

            const [url, options] = this.fetch.calls.mostRecent().args;
            expect(url).toBe('/api/cards');
            expect(options.method).toBe('GET');
            expect(options.headers['X-Requested-With']).toBe('XMLHttpRequest');
            expect(options.body).toBeUndefined();
        });

        it('puts object data for a GET in the query string', async function () {
            await apiRequest('/api/games', { data: { months: 3, hasReplay: true } });

            expect(this.fetch.calls.mostRecent().args[0]).toBe(
                '/api/games?months=3&hasReplay=true'
            );
        });

        it('adds to an existing query string', async function () {
            await apiRequest('/api/games?x=1', { data: { months: 3 } });

            expect(this.fetch.calls.mostRecent().args[0]).toBe('/api/games?x=1&months=3');
        });

        it('sends string data for other methods as the body, with the content type and auth header', async function () {
            await apiRequest('/api/decks', {
                type: 'POST',
                contentType: 'application/json',
                headers: { Authorization: 'Bearer abc' },
                data: JSON.stringify({ name: 'deck' })
            });

            const [url, options] = this.fetch.calls.mostRecent().args;
            expect(url).toBe('/api/decks');
            expect(options.method).toBe('POST');
            expect(options.body).toBe('{"name":"deck"}');
            expect(options.headers['Content-Type']).toBe('application/json');
            expect(options.headers.Authorization).toBe('Bearer abc');
        });

        it('stops the browser using its cache only when cache is false', async function () {
            await apiRequest('/api/stats', { cache: false });
            expect(this.fetch.calls.mostRecent().args[1].cache).toBe('no-store');

            await apiRequest('/api/stats');
            expect(this.fetch.calls.mostRecent().args[1].cache).toBe('default');
        });
    });

    describe('reading the response', function () {
        it('parses a JSON response', async function () {
            this.fetch.and.callFake(async () => jsonResponse({ success: true, decks: [1] }));

            expect(await apiRequest('/api/decks')).toEqual({ success: true, decks: [1] });
        });

        it('returns other responses as text', async function () {
            this.fetch.and.callFake(
                async () => new Response('hello', { headers: { 'Content-Type': 'text/plain' } })
            );

            expect(await apiRequest('/api/x')).toBe('hello');
        });

        it('returns nothing for a 204', async function () {
            this.fetch.and.callFake(async () => new Response(null, { status: 204 }));

            expect(await apiRequest('/api/x', { type: 'DELETE' })).toBeUndefined();
        });

        it('rejects with the status for a non-2xx response', async function () {
            this.fetch.and.callFake(async () => jsonResponse({ success: false }, 401));

            await expectAsync(apiRequest('/api/x')).toBeRejectedWith(
                jasmine.objectContaining({ status: 401 })
            );
        });

        it('rejects with status 0 when the request gets no response', async function () {
            this.fetch.and.callFake(async () => {
                throw new TypeError('Failed to fetch');
            });

            await expectAsync(apiRequest('/api/x')).toBeRejectedWith(
                jasmine.objectContaining({ status: 0 })
            );
        });

        it('rejects when a JSON response cannot be parsed', async function () {
            this.fetch.and.callFake(
                async () =>
                    new Response('<html>', { headers: { 'Content-Type': 'application/json' } })
            );

            await expectAsync(apiRequest('/api/x')).toBeRejectedWith(
                jasmine.objectContaining({ status: 200 })
            );
        });
    });

    describe('the forbidden handler', function () {
        it('is called for a 403, and the request still rejects', async function () {
            const handler = jasmine.createSpy('handler');
            setForbiddenHandler(handler);
            this.fetch.and.callFake(async () => jsonResponse({ message: 'Forbidden' }, 403));

            await expectAsync(apiRequest('/api/x')).toBeRejected();
            expect(handler).toHaveBeenCalledTimes(1);
        });

        it('is not called for other failures', async function () {
            const handler = jasmine.createSpy('handler');
            setForbiddenHandler(handler);
            this.fetch.and.callFake(async () => jsonResponse({}, 500));

            await expectAsync(apiRequest('/api/x')).toBeRejected();
            expect(handler).not.toHaveBeenCalled();
        });
    });
});
