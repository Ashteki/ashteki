const logger = require('../log.js');

class PatreonService {
    constructor(clientId, secret, userService, callbackUrl) {
        this.userService = userService;
        this.callbackUrl = callbackUrl;
        this.clientId = clientId;
        this.clientSecret = secret;
        this.patreonTokenUrl = 'https://www.patreon.com/api/oauth2/token';
    }

    exchangeOAuthToken(payload) {
        if (!this.clientId || !this.clientSecret) {
            return Promise.reject(new Error('Patreon OAuth client credentials are not configured'));
        }

        return this.postTokenRequest(payload);
    }

    async postTokenRequest(payload) {
        const response = await fetch(this.patreonTokenUrl, {
            method: 'POST',
            body: new URLSearchParams(payload),
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });
        const body = await response.text();

        // The callers log the failure with the username, so it is not logged here.
        if (response.status >= 400) {
            const parsedError = this.tryParseJson(body);
            const reason =
                (parsedError && (parsedError.error_description || parsedError.error)) || body;
            const err = new Error(
                `Patreon OAuth token exchange failed: status=${response.status} ${reason}`
            );
            err.statusCode = response.status;
            throw err;
        }

        const parsed = JSON.parse(body);
        if (!parsed || !parsed.access_token) {
            throw new Error('Patreon OAuth response was missing an access token');
        }

        return parsed;
    }

    tryParseJson(text) {
        try {
            return JSON.parse(text);
        } catch {
            return undefined;
        }
    }

    getPatreonStatusFromMemberships(payload) {
        const data = Array.isArray(payload?.data)
            ? payload.data
            : payload?.data
              ? [payload.data]
              : [];
        const included = Array.isArray(payload?.included) ? payload.included : [];
        const memberships = [...data, ...included].filter((entry) => {
            return entry && (entry.type === 'member' || entry.type === 'membership');
        });

        for (const membership of memberships) {
            const attributes = membership.attributes || {};
            const patronStatus = attributes.patron_status;
            const currentlyEntitledTiers = Array.isArray(attributes.currently_entitled_tiers)
                ? attributes.currently_entitled_tiers
                : [];
            const pledgeAmount = Number(
                attributes.will_pay_amount_cents ?? attributes.pledge_amount_cents ?? 0
            );

            if (
                patronStatus === 'active_patron' ||
                patronStatus === 'active_patron' ||
                currentlyEntitledTiers.length > 0 ||
                pledgeAmount > 0
            ) {
                logger.info('patreon pledged for active membership');
                return 'pledged';
            }
        }

        if (memberships.length > 0 || payload?.data) {
            logger.info('patreon linked for non-pledged user');
            return 'linked';
        }

        logger.info('patreon user is not linked');
        return 'none';
    }

    async requestPatreonJson(url, accessToken, username) {
        const response = await fetch(url, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: 'application/json'
            }
        });
        const text = await response.text();
        const body = this.tryParseJson(text);

        if (response.status === 401) {
            // An expired access token: the caller refreshes it and asks again.
            logger.info('Patreon access token for %s was rejected, refreshing it', username);
        } else if (response.status >= 400) {
            logger.error(
                'Patreon status request failed for %s: status=%s url=%s body=%s',
                username,
                response.status,
                url,
                text
            );
        }

        if (response.status >= 400) {
            const err = new Error(
                body && body.error ? body.error : `Patreon API request failed: ${response.status}`
            );
            err.statusCode = response.status;
            throw err;
        }

        return body || {};
    }

    async getPatreonStatusForUser(user) {
        if (!user || !user.patreon || !user.patreon.access_token) {
            return 'none';
        }

        // Patreon rejected the stored tokens: asking again cannot work until the user links
        // their account again.
        if (user.patreon.needs_relink) {
            return 'none';
        }

        const identityUrl =
            'https://www.patreon.com/api/oauth2/v2/identity?include=memberships&fields[member]=patron_status';

        const fetchStatus = async () => {
            logger.info('getting patreon status for %s', user.username);
            const response = await this.requestPatreonJson(
                identityUrl,
                user.patreon.access_token,
                user.username
            );
            logger.info('patreon response for %s: %s', user.username, JSON.stringify(response));

            return this.getPatreonStatusFromMemberships(response);
        };

        try {
            return await fetchStatus();
        } catch (err) {
            let failure = err;
            const statusCode = err && (err.statusCode || (err.response && err.response.statusCode));
            if (statusCode === 401 && user.patreon.refresh_token && this.refreshTokenForUser) {
                let refreshed;
                try {
                    refreshed = await this.refreshTokenForUser(user);
                } catch (refreshErr) {
                    logger.error(
                        'Error refreshing expired patreon token for %s: %s',
                        user.username,
                        await this.errorStreamToString(refreshErr)
                    );
                    return 'none';
                }

                if (!refreshed || !refreshed.access_token) {
                    // refreshTokenForUser has logged why.
                    return 'none';
                }

                user.patreon = { ...user.patreon, ...refreshed };
                try {
                    return await fetchStatus();
                } catch (retryErr) {
                    failure = retryErr;
                }
            }

            logger.error(
                'Error getting patreon status for %s: %s',
                user.username,
                await this.errorStreamToString(failure)
            );

            return 'none';
        }
    }

    async refreshTokenForUser(user) {
        if (!user || !user.patreon || !user.patreon.refresh_token) {
            return undefined;
        }

        if (!this.clientId || !this.clientSecret) {
            logger.error('Patreon OAuth client credentials are not configured for refresh');
            return undefined;
        }

        let response;
        try {
            response = await this.exchangeOAuthToken({
                grant_type: 'refresh_token',
                refresh_token: user.patreon.refresh_token,
                client_id: this.clientId,
                client_secret: this.clientSecret
            });
        } catch (err) {
            logger.error(
                'Error refreshing patreon account for %s, marking it for re-link: %s',
                user.username,
                await this.errorStreamToString(err)
            );
            // Mark user for re-link on refresh failure, so the tokens are not tried again
            user.patreon.needs_relink = true;
            if (this.userService) {
                try {
                    const userDetails = user.getDetails();
                    userDetails.patreon = { ...userDetails.patreon, needs_relink: true };
                    await this.userService.update(userDetails);
                } catch (updateErr) {
                    logger.error(
                        'Error marking patreon for re-link for %s: %s',
                        user.username,
                        updateErr.message
                    );
                }
            }
            return undefined;
        }

        let userDetails = user.getDetails();
        // eslint-disable-next-line require-atomic-updates
        user.patreon = userDetails.patreon = response;
        // Clear re-link flag on successful refresh
        userDetails.patreon.needs_relink = false;

        try {
            await this.userService.update(userDetails);
        } catch (err) {
            logger.error('Error saving refreshed patreon token for %s: %s', user.username, err);
            return undefined;
        }

        return response;
    }

    errorStreamToString(err) {
        if (!err) {
            return Promise.resolve('');
        }

        if (typeof err === 'string') {
            return Promise.resolve(err);
        }

        if (err.response && err.response.body) {
            if (typeof err.response.body === 'string') {
                return Promise.resolve(err.response.body);
            }

            if (err.response.body.error) {
                return Promise.resolve(err.response.body.error);
            }

            return Promise.resolve(JSON.stringify(err.response.body));
        }

        if (err.body) {
            if (typeof err.body === 'string') {
                return Promise.resolve(err.body);
            }

            if (err.body.error) {
                return Promise.resolve(err.body.error);
            }

            return Promise.resolve(JSON.stringify(err.body));
        }

        return Promise.resolve(String(err));
    }

    async linkAccount(username, code) {
        if (!code || !this.clientId || !this.clientSecret) {
            logger.error('Patreon OAuth link request is missing required configuration');
            return false;
        }

        let response;
        try {
            response = await this.exchangeOAuthToken({
                grant_type: 'authorization_code',
                code,
                client_id: this.clientId,
                client_secret: this.clientSecret,
                redirect_uri: this.callbackUrl
            });
        } catch (err) {
            logger.error(
                'Error linking patreon account for %s: %s',
                username,
                await this.errorStreamToString(err)
            );
            return false;
        }

        response.date = new Date();

        let user = await this.userService.getUserByUsername(username);
        if (!user) {
            logger.error('Error linking patreon account, user not found');
            return false;
        }

        user.patreon = response;

        try {
            let password = user.password;

            user.password = undefined;
            await this.userService.update(user);

            user.password = password;
        } catch (err) {
            logger.error(err);
            return false;
        }

        return user;
    }

    async unlinkAccount(username) {
        let user = await this.userService.getUserByUsername(username);
        if (!user) {
            logger.error('Error unlinking patreon account, user not found');
            return false;
        }

        user.patreon = undefined;

        try {
            await this.userService.update(user);
        } catch (err) {
            logger.error(err);
            return false;
        }

        return true;
    }
}

module.exports = PatreonService;
