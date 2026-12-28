const logger = require('../log.js');

const TimeoutMs = 10000;
// when Discord says to ask again later: how often to, and the longest to wait for each
const MostRetries = 3;
const LongestWaitMs = 5000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Calls to Discord: signing a user in with their Discord account (OAuth2), and the Ashes server's
 * members, asked about as its bot. The settings are the config's `discord` section.
 */
class DiscordService {
    constructor(settings) {
        this.settings = settings || {};
    }

    // Without all of them (local work, the tests) linking isn't offered
    get isConfigured() {
        const { clientId, clientSecret, botToken, guildId, callbackUrl } = this.settings;
        return !!(clientId && clientSecret && botToken && guildId && callbackUrl);
    }

    // Discord's page where a user approves the link, which comes back to callbackUrl
    authorizeUrl(state) {
        const params = new URLSearchParams({
            response_type: 'code',
            client_id: this.settings.clientId,
            redirect_uri: this.settings.callbackUrl,
            scope: 'identify',
            state
        });

        return `${this.settings.authorizeUrl}?${params}`;
    }

    // A league's role in the server and its channel there: { roleId, channelId }
    league(tag) {
        return this.settings.leagues?.[tag] || {};
    }

    get asBot() {
        return `Bot ${this.settings.botToken}`;
    }

    // Any answer but an error is returned. An error has Discord's status, if it answered, and
    // never the request, which can hold a token.
    async request(method, path, options = {}, retries = MostRetries) {
        const { authorization, form, json } = options;
        const response = await fetch(`${this.settings.apiUrl}${path}`, {
            method,
            headers: {
                Accept: 'application/json',
                ...(authorization && { Authorization: authorization }),
                ...(json && { 'Content-Type': 'application/json' })
            },
            // a form's content type is set by fetch
            body: json ? JSON.stringify(json) : form && new URLSearchParams(form),
            signal: AbortSignal.timeout(TimeoutMs)
        });
        const text = await response.text();
        let body;
        try {
            body = JSON.parse(text);
        } catch {
            body = undefined;
        }

        const waitMs = body?.retry_after * 1000;
        if (response.status === 429 && retries > 0 && waitMs <= LongestWaitMs) {
            await wait(waitMs);
            return this.request(method, path, options, retries - 1);
        }

        if (!response.ok) {
            const reason = body?.message || body?.error_description || body?.error || '';
            const err = new Error(`Discord: ${method} failed: status=${response.status} ${reason}`);
            err.statusCode = response.status;
            err.discordCode = body?.code;
            throw err;
        }

        return body;
    }

    // The access token for the code that Discord's page came back with
    async getAccessToken(code) {
        const body = await this.request('POST', '/oauth2/token', {
            form: {
                grant_type: 'authorization_code',
                code,
                redirect_uri: this.settings.callbackUrl,
                client_id: this.settings.clientId,
                client_secret: this.settings.clientSecret
            }
        });
        if (!body?.access_token) {
            throw new Error('Discord: the answer had no access token');
        }

        return body.access_token;
    }

    // Whose token it is
    async getUser(accessToken) {
        const body = await this.request('GET', '/users/@me', {
            authorization: `Bearer ${accessToken}`
        });
        if (!body?.id) {
            throw new Error('Discord: the answer had no user');
        }

        return { id: body.id, name: body.global_name || body.username };
    }

    // Tokens aren't kept, so one is given up once used. It would expire anyway.
    async revokeToken(accessToken) {
        try {
            await this.request('POST', '/oauth2/token/revoke', {
                form: {
                    token: accessToken,
                    token_type_hint: 'access_token',
                    client_id: this.settings.clientId,
                    client_secret: this.settings.clientSecret
                }
            });
        } catch (err) {
            logger.warn('Could not revoke a Discord token: %s', err.message);
        }
    }

    memberPath(discordId) {
        return `/guilds/${this.settings.guildId}/members/${encodeURIComponent(discordId)}`;
    }

    // Gives a member a role, or takes it away. Discord allows either when nothing changes.
    async setRole(discordId, roleId, has) {
        const path = `${this.memberPath(discordId)}/roles/${encodeURIComponent(roleId)}`;
        await this.request(has ? 'PUT' : 'DELETE', path, { authorization: this.asBot });
    }

    // Posts a message in a channel. It only notifies those whose Discord ids are in mentions.
    async sendMessage(channelId, content, mentions = []) {
        await this.request('POST', `/channels/${encodeURIComponent(channelId)}/messages`, {
            authorization: this.asBot,
            json: { content, allowed_mentions: { users: mentions } }
        });
    }

    /**
     * Whether someone is a member of the Ashes server. Throws if Discord gives no clear answer.
     * @returns {Promise<{ membership: string, name?: string, roles?: string[] }>} 'member',
     * 'pending' (they haven't accepted its rules yet) or 'none', and the name and role ids they
     * have there
     */
    async getMember(discordId) {
        try {
            const body = await this.request('GET', this.memberPath(discordId), {
                authorization: this.asBot
            });
            if (!body?.user) {
                throw new Error('Discord: the answer had no member');
            }

            return {
                membership: body.pending ? 'pending' : 'member',
                name: body.nick || body.user.global_name || body.user.username,
                roles: body.roles || []
            };
        } catch (err) {
            // Unknown Member; other 404s, such as a wrong server id, say nothing about them
            if (err.discordCode === 10007) {
                return { membership: 'none' };
            }

            throw err;
        }
    }
}

module.exports = DiscordService;
