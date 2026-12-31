const league = require('../../../server/api/league');
const discordApi = require('../../../server/api/discord');
const { DiscordLinkError } = require('../../../server/services/DiscordLinkService');
const LeagueMemberService = require('../../../server/services/LeagueMemberService');

const alice = { id: 'u1', username: 'alice_b' };

describe('LeagueMemberService', function () {
    beforeEach(function () {
        this.member = { membership: 'member', discordId: '1', roles: [] };
        this.matches = [
            {
                id: 'p1',
                pairedAt: new Date('2027-01-04'),
                opponent: { discordName: 'Bob D', discordId: '2', username: 'bob' }
            }
        ];
        this.events = {
            findMatchesToPlay: async () => this.matches,
            giveUpMatch: jasmine.createSpy('giveUpMatch').and.resolveTo(true)
        };
        this.links = {
            isNeededFor: (tag) => tag === 'phx',
            memberOf: jasmine.createSpy('memberOf').and.callFake(async () => this.member),
            start: async (userId, { join }) => `https://discord.test/${userId}/${join}`
        };
        this.discord = {
            league: (tag) => (tag === 'phx' ? { roleId: 'role', channelId: 'channel' } : {}),
            setRole: jasmine.createSpy('setRole').and.resolveTo(),
            sendMessage: jasmine.createSpy('sendMessage').and.resolveTo()
        };
        this.playing = false;
        this.service = new LeagueMemberService({
            eventService: this.events,
            discordLinks: this.links,
            discord: this.discord,
            isPlayingMatch: () => this.playing
        });
        this.expectRefusal = (promise, message) =>
            expectAsync(promise).toBeRejectedWithError(DiscordLinkError, message);
    });

    it('says whether someone is in the league, and their matches, without Discord ids', async function () {
        this.member.roles = ['role'];

        expect(await this.service.view('phx', alice)).toEqual({
            available: true,
            membership: 'member',
            isIn: true,
            matches: [{ opponent: 'bob', pairedAt: new Date('2027-01-04') }]
        });
    });

    it('is not offered without the role', async function () {
        expect(await this.service.view('ffl', alice)).toEqual({ available: false });
        await this.expectRefusal(this.service.join('ffl', alice), /at the moment/);
        await this.expectRefusal(this.service.leave('ffl', alice, false), /at the moment/);
    });

    it('gives the role to someone who joins', async function () {
        expect(await this.service.join('phx', alice)).toEqual({});
        expect(this.discord.setRole).toHaveBeenCalledOnceWith('1', 'role', true);
    });

    it('sends someone to link their account, or to join the server, first', async function () {
        this.member = { membership: 'unlinked' };
        expect(await this.service.join('phx', alice)).toEqual({
            discordUrl: 'https://discord.test/u1/phx'
        });

        for (const membership of ['none', 'pending']) {
            this.member = { membership, discordId: '1' };
            expect(await this.service.join('phx', alice)).toEqual({ discord: membership });
        }

        expect(this.discord.setRole).not.toHaveBeenCalled();
    });

    it('changes nothing when Discord does not answer', async function () {
        this.discord.setRole.and.rejectWith(new Error('down'));
        await this.expectRefusal(this.service.join('phx', alice), /try again/);
        await this.expectRefusal(this.service.leave('phx', alice, true), /try again/);
        expect(this.events.giveUpMatch).not.toHaveBeenCalled();

        this.links.memberOf.and.rejectWith(new Error('down'));
        await this.expectRefusal(this.service.join('phx', alice), /try again/);
        expect(await this.service.view('phx', alice)).toEqual({
            available: true,
            membership: 'unknown'
        });
    });

    it('leaves the match open for someone leaving after it', async function () {
        this.playing = true;
        await this.service.leave('phx', alice, false);

        expect(this.discord.setRole).toHaveBeenCalledOnceWith('1', 'role', false);
        expect(this.events.giveUpMatch).not.toHaveBeenCalled();
        expect(this.discord.sendMessage).not.toHaveBeenCalled();
    });

    it('closes the match of someone leaving now, and tells the opponent', async function () {
        await this.service.leave('phx', alice, true);

        expect(this.discord.setRole).toHaveBeenCalledOnceWith('1', 'role', false);
        expect(this.events.giveUpMatch).toHaveBeenCalledOnceWith('p1', 'alice_b');
        expect(this.discord.sendMessage).toHaveBeenCalledOnceWith(
            'channel',
            "alice\\_b has left the Phoenix League and has dropped from their game with <@2>, so it won't be played.",
            ['2']
        );
    });

    it('names an opponent whose Discord id is not known', async function () {
        this.matches[0].opponent = { discordName: '@Bob*' };
        await this.service.leave('phx', alice, true);

        const [, text, mentions] = this.discord.sendMessage.calls.mostRecent().args;
        expect(text).toContain('game with \\@Bob\\*,');
        expect(mentions).toEqual([]);
    });

    it('tells no one of a match that was played meanwhile', async function () {
        this.events.giveUpMatch.and.resolveTo(false);
        await this.service.leave('phx', alice, true);
        expect(this.discord.sendMessage).not.toHaveBeenCalled();
    });

    it('has left even if the opponent could not be told', async function () {
        this.discord.sendMessage.and.rejectWith(new Error('down'));
        await expectAsync(this.service.leave('phx', alice, true)).toBeResolved();
    });

    it('does not give up a match they are in a game for', async function () {
        this.playing = true;
        await this.expectRefusal(this.service.leave('phx', alice, true), /in a game/);
        expect(this.discord.setRole).not.toHaveBeenCalled();
    });

    it('lets someone who has left the server give up their match', async function () {
        this.member = { membership: 'none', discordId: '1' };
        await this.service.leave('phx', alice, true);
        expect(this.discord.setRole).not.toHaveBeenCalled();
        expect(this.events.giveUpMatch).toHaveBeenCalled();
    });
});

// The routes of an API, with a way to call one
function routesOf(api, options) {
    const routes = {};
    const add =
        (method) =>
        (path, ...handlers) =>
            (routes[`${method} ${path}`] = handlers.at(-1));
    const server = Object.fromEntries(
        ['get', 'post', 'put', 'delete'].map((method) => [method, add(method)])
    );
    api.init(server, options);

    return async (route, req) => {
        const res = jasmine.createSpyObj('res', ['send', 'status']);
        res.status.and.returnValue(res);
        await routes[route](req, res, fail);
        return res;
    };
}

describe('joining and leaving a league through the API', function () {
    beforeEach(function () {
        this.members = jasmine.createSpyObj('leagueMembers', ['join', 'leave']);
        this.members.join.and.resolveTo({ discord: 'none' });
        this.members.leave.and.rejectWith(new DiscordLinkError('No.'));
        const services = {
            leagueMembers: this.members,
            eventService: {},
            gameService: {},
            userService: {}
        };
        const call = routesOf(league, services);
        this.call = (action, tag, body) =>
            call(`post /api/leagues/:tag/${action}`, { params: { tag }, user: alice, body });
    });

    it('answers with what is to be done first, or why it was refused', async function () {
        const joined = await this.call('join', 'phx');
        expect(joined.send).toHaveBeenCalledWith({ success: true, discord: 'none' });

        // only a true giveUp gives up a match
        const left = await this.call('leave', 'phx', { giveUp: 'false' });
        expect(this.members.leave).toHaveBeenCalledOnceWith('phx', alice, false);
        expect(left.send).toHaveBeenCalledWith({ success: false, message: 'No.' });
    });

    it('has no other leagues', async function () {
        expect((await this.call('join', 'constructor')).status).toHaveBeenCalledWith(404);
        expect(this.members.join).not.toHaveBeenCalled();
    });
});

describe('the bot asking whether a Discord account is linked', function () {
    beforeEach(function () {
        this.settings = { lobbySecret: 'secret' };
        const call = routesOf(discordApi, {
            discordLinks: {
                discord: { settings: this.settings },
                usersOf: async (ids) =>
                    new Map(ids.includes('1') ? [['1', { _id: 'u1', username: 'alice' }]] : [])
            }
        });
        this.ask = (discordId, authorization) =>
            call('get /api/discord/accounts/:discordId', {
                params: { discordId },
                get: () => authorization
            });
    });

    it('is told only that', async function () {
        const linked = await this.ask('1', 'Bearer secret');
        expect(linked.send).toHaveBeenCalledWith({ success: true, linked: true });
        const unlinked = await this.ask('2', 'Bearer secret');
        expect(unlinked.send).toHaveBeenCalledWith({ success: true, linked: false });
    });

    it('needs the secret, and one to be set', async function () {
        expect((await this.ask('1', 'Bearer wrong')).status).toHaveBeenCalledWith(403);
        expect((await this.ask('1', undefined)).status).toHaveBeenCalledWith(403);

        this.settings.lobbySecret = '';
        expect((await this.ask('1', 'Bearer ')).status).toHaveBeenCalledWith(403);
    });
});
