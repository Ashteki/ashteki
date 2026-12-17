const PatreonService = require('../../server/services/PatreonService');

describe('Patreon status refresh on 401', function () {
    it('refreshes the access token and retries when the API rejects the current token', async function () {
        const service = new PatreonService(
            'client-id',
            'client-secret',
            {
                update: async () => {}
            },
            'https://example.com/patreon'
        );

        const originalUser = {
            username: 'test-user',
            patreon: {
                access_token: 'expired-token',
                refresh_token: 'refresh-token'
            },
            getDetails() {
                return { patreon: this.patreon };
            }
        };

        spyOn(service, 'requestPatreonJson').and.callFake(async (url, token) => {
            if (token === 'expired-token') {
                const err = new Error('Patreon API request failed: 401');
                err.statusCode = 401;
                throw err;
            }

            return {
                data: { id: 'user-1', type: 'user' },
                included: [{ type: 'member', attributes: { patron_status: 'active_patron' } }]
            };
        });

        spyOn(service, 'refreshTokenForUser').and.callFake(async () => {
            originalUser.patreon.access_token = 'fresh-token';
            return { access_token: 'fresh-token', refresh_token: 'refresh-token' };
        });

        const result = await service.getPatreonStatusForUser(originalUser);

        expect(result).toBe('pledged');
        expect(originalUser.patreon.access_token).toBe('fresh-token');
    });
});

describe('Patreon status when the refresh token is rejected', function () {
    const logger = require('../../server/log.js');

    function makeUser(patreon) {
        return {
            username: 'test-user',
            patreon,
            getDetails() {
                return { username: this.username, patreon: this.patreon };
            }
        };
    }

    function respond(status, body) {
        return { status, text: async () => JSON.stringify(body) };
    }

    beforeEach(function () {
        this.userService = jasmine.createSpyObj('userService', ['update']);
        this.userService.update.and.resolveTo();
        this.service = new PatreonService(
            'client-id',
            'client-secret',
            this.userService,
            'https://example.com/patreon'
        );
        this.fetch = spyOn(global, 'fetch').and.callFake(async (url) => {
            if (url.includes('/oauth2/token')) {
                return respond(401, { error: 'invalid_grant' });
            }

            return respond(401, { errors: [{ code_name: 'Unauthorized' }] });
        });
        this.errors = spyOn(logger, 'error');
        this.infos = spyOn(logger, 'info');
    });

    it('tries the refresh once and marks the account for re-link', async function () {
        const user = makeUser({ access_token: 'expired', refresh_token: 'revoked' });

        const status = await this.service.getPatreonStatusForUser(user);

        expect(status).toBe('none');
        const tokenCalls = this.fetch.calls.allArgs().filter(([url]) => url.includes('/token'));
        expect(tokenCalls.length).toBe(1);
        expect(user.patreon.needs_relink).toBe(true);
        expect(this.userService.update).toHaveBeenCalledWith(
            jasmine.objectContaining({
                patreon: jasmine.objectContaining({ needs_relink: true })
            })
        );
    });

    it('names the user in every error it logs, and logs the expired token as info', async function () {
        const user = makeUser({ access_token: 'expired', refresh_token: 'revoked' });

        await this.service.getPatreonStatusForUser(user);

        expect(this.errors).toHaveBeenCalled();
        for (const args of this.errors.calls.allArgs()) {
            expect(args).toContain('test-user');
        }
        const errorText = JSON.stringify(this.errors.calls.allArgs());
        expect(errorText).toContain('invalid_grant');
        expect(errorText).not.toContain('Patreon status request failed');
        expect(this.infos).toHaveBeenCalledWith(
            'Patreon access token for %s was rejected, refreshing it',
            'test-user'
        );
    });

    it('does not call Patreon for an account marked for re-link', async function () {
        const user = makeUser({
            access_token: 'expired',
            refresh_token: 'revoked',
            needs_relink: true
        });

        const status = await this.service.getPatreonStatusForUser(user);

        expect(status).toBe('none');
        expect(this.fetch).not.toHaveBeenCalled();
        expect(this.errors).not.toHaveBeenCalled();
    });

    it('still logs other failed status requests as errors, with the user', async function () {
        this.fetch.and.resolveTo(respond(500, { errors: [] }));
        const user = makeUser({ access_token: 'token', refresh_token: 'refresh' });

        const status = await this.service.getPatreonStatusForUser(user);

        expect(status).toBe('none');
        expect(this.errors).toHaveBeenCalledWith(
            'Patreon status request failed for %s: status=%s url=%s body=%s',
            'test-user',
            500,
            jasmine.any(String),
            jasmine.any(String)
        );
        const tokenCalls = this.fetch.calls.allArgs().filter(([url]) => url.includes('/token'));
        expect(tokenCalls.length).toBe(0);
    });
});
