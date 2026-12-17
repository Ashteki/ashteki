const { httpRequest } = require('../../server/util');
const PatreonService = require('../../server/services/PatreonService');

describe('HTTP requests through fetch', function () {
    describe('util.httpRequest', function () {
        it('resolves with the body as text', async function () {
            spyOn(global, 'fetch').and.resolveTo(new Response('{"ok":true}', { status: 200 }));

            const body = await httpRequest('https://example.com/data');

            expect(global.fetch).toHaveBeenCalledWith('https://example.com/data');
            expect(body).toBe('{"ok":true}');
        });

        it('resolves with a Buffer when encoding is null', async function () {
            const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
            spyOn(global, 'fetch').and.resolveTo(new Response(bytes, { status: 200 }));

            const body = await httpRequest('https://example.com/avatar.png', { encoding: null });

            expect(Buffer.isBuffer(body)).toBe(true);
            expect([...body]).toEqual([...bytes]);
        });

        it('rejects with the status code on a non-200 response', async function () {
            spyOn(global, 'fetch').and.resolveTo(new Response('missing', { status: 404 }));

            await expectAsync(httpRequest('https://example.com/nope')).toBeRejectedWith(
                jasmine.objectContaining({ statusCode: 404 })
            );
        });
    });

    describe('PatreonService', function () {
        beforeEach(function () {
            this.service = new PatreonService(
                'client-id',
                'client-secret',
                null,
                'https://example.com/patreon'
            );
        });

        it('posts the token exchange as a form and returns the parsed token', async function () {
            spyOn(global, 'fetch').and.resolveTo(
                new Response('{"access_token":"abc","refresh_token":"def"}', { status: 200 })
            );

            const token = await this.service.exchangeOAuthToken({
                grant_type: 'authorization_code',
                code: 'xyz'
            });

            expect(token.access_token).toBe('abc');
            const [url, options] = global.fetch.calls.mostRecent().args;
            expect(url).toBe('https://www.patreon.com/api/oauth2/token');
            expect(options.method).toBe('POST');
            expect(options.body.toString()).toBe('grant_type=authorization_code&code=xyz');
        });

        it('rejects the token exchange with the Patreon error description', async function () {
            spyOn(global, 'fetch').and.resolveTo(
                new Response('{"error":"invalid_grant","error_description":"Bad code"}', {
                    status: 400
                })
            );

            await expectAsync(
                this.service.exchangeOAuthToken({ grant_type: 'authorization_code' })
            ).toBeRejectedWithError('Patreon OAuth token exchange failed: status=400 Bad code');
        });

        it('sends the bearer token and parses the JSON response', async function () {
            spyOn(global, 'fetch').and.resolveTo(
                new Response('{"data":{"id":"1"}}', { status: 200 })
            );

            const body = await this.service.requestPatreonJson('https://example.com/me', 'tok');

            expect(body).toEqual({ data: { id: '1' } });
            const [, options] = global.fetch.calls.mostRecent().args;
            expect(options.headers.Authorization).toBe('Bearer tok');
        });

        it('rejects with the status code when the API refuses the token', async function () {
            spyOn(global, 'fetch').and.resolveTo(
                new Response('{"error":"unauthorized"}', { status: 401 })
            );

            await expectAsync(
                this.service.requestPatreonJson('https://example.com/me', 'expired')
            ).toBeRejectedWith(jasmine.objectContaining({ statusCode: 401 }));
        });
    });
});
