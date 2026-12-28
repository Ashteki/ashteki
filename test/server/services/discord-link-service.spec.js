const DiscordService = require('../../../server/services/DiscordService');
const {
    DiscordLinkError,
    DiscordLinkService
} = require('../../../server/services/DiscordLinkService');

const settings = {
    clientId: 'client',
    clientSecret: 'secret',
    botToken: 'bot',
    guildId: 'guild',
    callbackUrl: 'https://example.com/discord',
    apiUrl: 'https://discord.test/api',
    authorizeUrl: 'https://discord.test/authorize'
};

describe('DiscordService', function () {
    beforeEach(function () {
        this.service = new DiscordService(settings);
        this.answer = (status, body) =>
            spyOn(global, 'fetch').and.resolveTo(
                new Response(status === 204 ? null : JSON.stringify(body), { status })
            );
    });

    it('is configured only with every setting', function () {
        expect(this.service.isConfigured).toBe(true);
        expect(new DiscordService({ ...settings, botToken: '' }).isConfigured).toBe(false);
        expect(new DiscordService(undefined).isConfigured).toBe(false);
    });

    it('sends the user to approve the link, without any secret', function () {
        const url = new URL(this.service.authorizeUrl('abc'));

        expect(url.origin + url.pathname).toBe('https://discord.test/authorize');
        expect(Object.fromEntries(url.searchParams)).toEqual({
            response_type: 'code',
            client_id: 'client',
            redirect_uri: 'https://example.com/discord',
            scope: 'identify',
            state: 'abc'
        });
    });

    it('exchanges the code as a form', async function () {
        this.answer(200, { access_token: 'token' });

        expect(await this.service.getAccessToken('code')).toBe('token');
        const [url, { method, body }] = global.fetch.calls.mostRecent().args;
        expect([method, url]).toEqual(['POST', 'https://discord.test/api/oauth2/token']);
        expect(body.get('code')).toBe('code');
        expect(body.get('grant_type')).toBe('authorization_code');
        expect(body.get('redirect_uri')).toBe('https://example.com/discord');
    });

    it('asks about a member as the bot', async function () {
        this.answer(200, {
            pending: false,
            nick: 'Annie',
            roles: ['r1'],
            user: { username: 'ann' }
        });

        expect(await this.service.getMember('42')).toEqual({
            membership: 'member',
            name: 'Annie',
            roles: ['r1']
        });
        const [url, { headers }] = global.fetch.calls.mostRecent().args;
        expect(url).toBe('https://discord.test/api/guilds/guild/members/42');
        expect(headers.Authorization).toBe('Bot bot');
    });

    it('knows who has not accepted the rules', async function () {
        this.answer(200, { pending: true, user: { username: 'ann' } });
        expect((await this.service.getMember('42')).membership).toBe('pending');
    });

    it('knows who is not a member', async function () {
        this.answer(404, { code: 10007, message: 'Unknown Member' });
        expect(await this.service.getMember('42')).toEqual({ membership: 'none' });
    });

    it('does not take a wrong server or a failure for someone who is not a member', async function () {
        this.answer(404, { code: 10004, message: 'Unknown Guild' });
        await expectAsync(this.service.getMember('42')).toBeRejected();

        global.fetch.and.resolveTo(new Response('oops', { status: 500 }));
        await expectAsync(this.service.getMember('42')).toBeRejected();
    });

    it('gives a member a role, and takes it away', async function () {
        this.answer(204);
        await this.service.setRole('42', 'r1', true);
        await this.service.setRole('42', 'r1', false);

        const url = 'https://discord.test/api/guilds/guild/members/42/roles/r1';
        expect(global.fetch.calls.allArgs().map(([url, { method }]) => [method, url])).toEqual([
            ['PUT', url],
            ['DELETE', url]
        ]);
    });

    it('notifies only those it means to in a message', async function () {
        this.answer(200, {});
        await this.service.sendMessage('c1', '@everyone <@42>', ['42']);

        const [url, { body, headers }] = global.fetch.calls.mostRecent().args;
        expect(url).toBe('https://discord.test/api/channels/c1/messages');
        expect(headers['Content-Type']).toBe('application/json');
        expect(JSON.parse(body)).toEqual({
            content: '@everyone <@42>',
            allowed_mentions: { users: ['42'] }
        });
    });

    it('asks again when Discord says to wait, but not for ever', async function () {
        const limited = () => new Response('{"retry_after":0.001}', { status: 429 });
        const found = () => new Response('{"user":{"username":"ann"}}', { status: 200 });
        spyOn(global, 'fetch').and.returnValues(limited(), found());
        expect((await this.service.getMember('42')).name).toBe('ann');

        global.fetch.and.callFake(async () => limited());
        global.fetch.calls.reset();
        await expectAsync(this.service.getMember('42')).toBeRejected();
        expect(global.fetch).toHaveBeenCalledTimes(4);
    });
});

// The collections, as far as the service uses them
function fakeDb() {
    const users = [
        { _id: 'u1', username: 'ann' },
        { _id: 'u2', username: 'bob' }
    ];
    const states = [];
    const events = [];
    const eventPlayers = [];
    const byId = (id) => users.find(({ _id }) => _id === id);

    return {
        users,
        states,
        events,
        eventPlayers,
        byId,
        collection: (name) =>
            ({
                users: {
                    createIndex: async () => {},
                    findOne: async ({ _id }) => byId(_id),
                    async updateOne({ _id }, { $set, $unset }) {
                        const { discord } = $set || {};
                        if (
                            users.some(
                                (u) => u._id !== _id && discord && u.discord?.id === discord.id
                            )
                        ) {
                            throw Object.assign(new Error('duplicate'), { code: 11000 });
                        }

                        const { 'discord.name': name, ...rest } = $set || {};
                        Object.assign(byId(_id), rest);
                        if (name) {
                            byId(_id).discord.name = name;
                        }
                        Object.keys($unset || {}).forEach((key) => delete byId(_id)[key]);
                    }
                },
                discordLinkStates: {
                    createIndex: async () => {},
                    insertOne: async (doc) => states.push(doc),
                    async findOneAndDelete({ _id, userId, expiresAt }) {
                        const i = states.findIndex(
                            (s) =>
                                s._id === _id && s.userId === userId && s.expiresAt > expiresAt.$gt
                        );
                        return i < 0 ? null : states.splice(i, 1)[0];
                    }
                },
                events: {
                    findOne: async ({ _id, kind, status }) =>
                        events.find(
                            (e) =>
                                _id.$in.includes(e._id) &&
                                e.kind === kind &&
                                status.$in.includes(e.status)
                        )
                },
                eventPlayers: {
                    updateMany: async ({ discordId }, { $set }) =>
                        eventPlayers
                            .filter((p) => p.discordId === discordId)
                            .forEach((p) => Object.assign(p, $set)),
                    find: ({ userId, status }) => ({
                        toArray: async () =>
                            eventPlayers.filter((p) => p.userId === userId && p.status === status)
                    })
                }
            })[name]
    };
}

describe('DiscordLinkService', function () {
    beforeEach(function () {
        this.db = fakeDb();
        this.discord = {
            isConfigured: true,
            authorizeUrl: (state) => `https://discord.test/?state=${state}`,
            getAccessToken: jasmine.createSpy('getAccessToken').and.resolveTo('token'),
            getUser: jasmine.createSpy('getUser').and.resolveTo({ id: '42', name: 'Ann' }),
            getMember: jasmine
                .createSpy('getMember')
                .and.resolveTo({ membership: 'member', name: 'Ann' }),
            revokeToken: jasmine.createSpy('revokeToken').and.resolveTo()
        };
        this.service = new DiscordLinkService(undefined, this.discord, this.db);
        this.time = new Date('2026-12-28T12:00:00Z');
        this.service.now = () => this.time;

        this.start = async (userId) =>
            new URL(await this.service.start(userId)).searchParams.get('state');
        this.link = async (userId) => this.service.finish(userId, 'code', await this.start(userId));
        this.expectRefusal = (promise, message) =>
            expectAsync(promise).toBeRejectedWithError(DiscordLinkError, message);
    });

    it('links the account', async function () {
        expect(await this.link('u1')).toEqual({ name: 'Ann' });

        expect(this.db.byId('u1').discord).toEqual({ id: '42', name: 'Ann', linkedAt: this.time });
        expect(this.discord.revokeToken).toHaveBeenCalledWith('token');
        expect(await this.service.view('u1')).toEqual({
            available: true,
            name: 'Ann',
            membership: 'member'
        });
    });

    it('takes a state only once', async function () {
        const state = await this.start('u1');
        await this.service.finish('u1', 'code', state);

        await this.expectRefusal(this.service.finish('u1', 'code', state), /expired/);
    });

    it("refuses another user's state", async function () {
        const state = await this.start('u1');

        await this.expectRefusal(this.service.finish('u2', 'code', state), /expired/);
        expect(this.discord.getAccessToken).not.toHaveBeenCalled();
        expect(this.db.byId('u2').discord).toBeUndefined();
    });

    it('refuses a state that has expired', async function () {
        const state = await this.start('u1');
        this.time = new Date(this.time.getTime() + 11 * 60 * 1000);

        await this.expectRefusal(this.service.finish('u1', 'code', state), /expired/);
    });

    it('refuses a state or code that is not text', async function () {
        await this.start('u1');

        await this.expectRefusal(this.service.finish('u1', 'code', { $ne: '' }), /needed/);
        await this.expectRefusal(this.service.finish('u1', undefined, 'x'), /needed/);
    });

    it('refuses an account that another user has linked, and still gives up the token', async function () {
        await this.link('u1');
        this.discord.revokeToken.calls.reset();

        await this.expectRefusal(this.link('u2'), /another Ashteki user/);
        expect(this.db.byId('u2').discord).toBeUndefined();
        expect(this.discord.revokeToken).toHaveBeenCalled();
    });

    it('links nothing when Discord does not confirm the account', async function () {
        this.discord.getUser.and.rejectWith(new Error('down'));

        await this.expectRefusal(this.link('u1'), /try again/);
        expect(this.db.byId('u1').discord).toBeUndefined();
        expect(this.discord.revokeToken).toHaveBeenCalledWith('token');
    });

    it('shows the link when Discord cannot say whether they are a member', async function () {
        await this.link('u1');
        this.discord.getMember.and.rejectWith(new Error('down'));

        expect(await this.service.view('u1')).toEqual({
            available: true,
            name: 'Ann',
            membership: 'unknown'
        });
    });

    it('says who is a member, and keeps their name up to date', async function () {
        expect(await this.service.membershipOf('u1')).toBe('unlinked');

        await this.link('u1');
        this.discord.getMember.and.resolveTo({ membership: 'member', name: 'Annie' });
        expect(await this.service.membershipOf('u1')).toBe('member');
        expect(this.db.byId('u1').discord.name).toBe('Annie');

        this.discord.getMember.and.resolveTo({ membership: 'none' });
        expect(await this.service.membershipOf('u1')).toBe('none');
        expect(this.db.byId('u1').discord.name).toBe('Annie');

        this.discord.getMember.and.rejectWith(new Error('down'));
        await expectAsync(this.service.membershipOf('u1')).toBeRejected();
    });

    it('gives back the tournament they were registering for', async function () {
        const url = new URL(await this.service.start('u1', { register: 'winter-cup' }));
        const linked = await this.service.finish('u1', 'code', url.searchParams.get('state'));

        expect(linked).toEqual({ name: 'Ann', register: 'winter-cup' });
    });

    it('makes the user the league player paired with the account', async function () {
        const paired = { discordId: '42', username: 'bob', linkedBy: 'game' };
        const other = { discordId: '43' };
        this.db.eventPlayers.push(paired, other);
        await this.link('u1');

        expect(paired).toEqual({
            discordId: '42',
            userId: 'u1',
            username: 'ann',
            linkedBy: 'discord'
        });
        expect(other).toEqual({ discordId: '43' });
    });

    it('is needed for a league once its role is set', async function () {
        this.discord.league = (tag) => (tag === 'phx' ? { roleId: 'r' } : {});
        expect(this.service.isNeededFor('phx')).toBe(true);
        expect(this.service.isNeededFor('ffl')).toBe(false);

        this.discord.isConfigured = false;
        expect(this.service.isNeededFor('phx')).toBe(false);
    });

    it('is not offered without settings', async function () {
        this.discord.isConfigured = false;

        expect(await this.service.view('u1')).toEqual({ available: false });
        await this.expectRefusal(this.service.start('u1'), /at the moment/);
    });

    it('unlinks an account, which someone else can then link', async function () {
        await this.link('u1');
        await this.service.unlink('u1');

        expect(this.db.byId('u1').discord).toBeUndefined();
        expect((await this.link('u2')).name).toBe('Ann');
    });

    describe('for someone playing in a tournament', function () {
        beforeEach(async function () {
            await this.link('u1');
            this.event = { _id: 'e1', kind: 'tournament', name: 'The Cup', status: 'registration' };
            this.db.events.push(this.event);
            this.db.eventPlayers.push({ userId: 'u1', eventId: 'e1', status: 'registered' });
        });

        it('keeps the link until it has finished', async function () {
            await this.expectRefusal(this.service.unlink('u1'), /The Cup/);

            this.event.status = 'finished';
            await this.service.unlink('u1');
            expect(this.db.byId('u1').discord).toBeUndefined();
        });

        it('allows linking the same account again, but not another', async function () {
            this.discord.getUser.and.resolveTo({ id: '42', name: 'Ann B' });
            expect((await this.link('u1')).name).toBe('Ann B');

            this.discord.getUser.and.resolveTo({ id: '43', name: 'Bob' });
            await this.expectRefusal(this.link('u1'), /The Cup/);
            expect(this.db.byId('u1').discord.id).toBe('42');
        });

        it('does not count a league', async function () {
            this.event.kind = 'league';
            await this.service.unlink('u1');
            expect(this.db.byId('u1').discord).toBeUndefined();
        });
    });
});
