const http = require('http');

const Lobby = require('../../../server/lobby');
const status = require('../../../server/api/status');
const { assessStatus, fetchStatus, getPushArgs } = require('../../../server/scripts/release');

function makeLobby() {
    const noop = () => {};
    return new Lobby(null, {
        io: { use: noop, on: noop },
        router: { on: noop },
        userService: { on: noop },
        deckService: {},
        cardService: {},
        configService: {}
    });
}

// registers the route on a fake server and calls it
function callStatus(options) {
    let handler;
    status.init({ get: (path, fn) => (handler = fn) }, options);

    const res = {
        statusCode: 200,
        headers: {},
        status(code) {
            this.statusCode = code;
            return this;
        },
        set(name, value) {
            this.headers[name] = value;
            return this;
        },
        send(body) {
            this.body = body;
            return this;
        }
    };
    handler({}, res);
    return res;
}

describe('game status', function () {
    beforeEach(function () {
        // the lobby starts timers; keep them from running
        jasmine.clock().install();
        this.lobby = makeLobby();
        this.lobby.games = {
            a: { started: true },
            b: { started: true },
            c: { started: false }
        };
    });

    afterEach(function () {
        jasmine.clock().uninstall();
    });

    it('counts running and waiting games in the lobby', function () {
        expect(this.lobby.getGameCounts()).toEqual({ running: 2, pending: 1 });
    });

    it('counts nothing when there are no games', function () {
        this.lobby.games = {};

        expect(this.lobby.getGameCounts()).toEqual({ running: 0, pending: 0 });
    });

    it('/api/status returns the counts without a login and is not cached', function () {
        const res = callStatus({ lobby: this.lobby });

        expect(res.statusCode).toBe(200);
        expect(res.body).toEqual({ success: true, runningGames: 2, pendingGames: 1 });
        expect(res.headers['Cache-Control']).toBe('no-store');
    });

    it('/api/status answers 503 if there is no lobby', function () {
        const res = callStatus({});

        expect(res.statusCode).toBe(503);
        expect(res.body.success).toBe(false);
    });
});

describe('release status check', function () {
    it('goes ahead without asking when no games are running or waiting', function () {
        const result = assessStatus({ runningGames: 0, pendingGames: 0 });

        expect(result.ask).toBe(false);
        expect(result.message).toContain('0 game(s) in progress');
    });

    it('asks when games are running', function () {
        expect(assessStatus({ runningGames: 3, pendingGames: 0 }).ask).toBe(true);
    });

    it('asks when games are waiting to start', function () {
        expect(assessStatus({ runningGames: 0, pendingGames: 1 }).ask).toBe(true);
    });

    it('asks when the status could not be read', function () {
        const failed = assessStatus(undefined, new Error('HTTP 503'));
        const notJson = assessStatus(undefined);

        expect(failed.ask).toBe(true);
        expect(failed.message).toContain('HTTP 503');
        expect(notJson.ask).toBe(true);
        expect(notJson.message).toContain('not a game count');
    });

    describe('reading the live status', function () {
        // a local stand-in for the site: answers every request with `reply`.
        // A variable, not this.reply: each spec gets its own `this` in Jasmine.
        let reply;

        beforeAll(function (done) {
            this.server = http.createServer((req, res) => {
                res.writeHead(reply.status, { 'Content-Type': reply.type });
                res.end(reply.body);
            });
            this.server.listen(0, '127.0.0.1', () => {
                this.url = `http://127.0.0.1:${this.server.address().port}/api/status`;
                done();
            });
        });

        afterAll(function (done) {
            this.server.close(done);
        });

        it('reads the counts from the status JSON', async function () {
            reply = {
                status: 200,
                type: 'application/json',
                body: JSON.stringify({ runningGames: 2, pendingGames: 0 })
            };

            const result = await fetchStatus(this.url);

            expect(result.ask).toBe(true);
            expect(result.message).toContain('2 game(s) in progress');
        });

        it('asks when the site answers with its HTML page instead', async function () {
            reply = { status: 200, type: 'text/html', body: '<!DOCTYPE html><html></html>' };

            const result = await fetchStatus(this.url);

            expect(result.ask).toBe(true);
            expect(result.message).toContain('not a game count');
        });

        it('asks when the site answers with an error', async function () {
            reply = { status: 502, type: 'text/plain', body: 'Bad gateway' };

            const result = await fetchStatus(this.url);

            expect(result.ask).toBe(true);
            expect(result.message).toContain('HTTP 502');
        });
    });
});

describe('release branches', function () {
    it('pushes master to every deploy branch', function () {
        expect(getPushArgs()).toEqual([
            'push',
            '--atomic',
            'origin',
            'master',
            'master:gamenode1',
            'master:gamenode_2',
            'master:lobby_prod'
        ]);
    });

    it('leaves out the game nodes for a lobby release', function () {
        expect(getPushArgs(true)).toEqual([
            'push',
            '--atomic',
            'origin',
            'master',
            'master:lobby_prod'
        ]);
    });
});
