const { once } = require('events');
const { setImmediate: flush } = require('timers/promises');
const Sentry = require('@sentry/node');
const logger = require('../../server/log');
const { createRedisClient, retryDelay } = require('../../server/redisClient');
const GameRouter = require('../../server/gamerouter');
const Socket = require('../../server/socket');
const Lobby = require('../../server/lobby');

// flush() lets the promise callbacks queued so far run

describe('outages', function () {
    describe('the redis client', function () {
        it('waits longer between attempts, up to 5 seconds, and never gives up', function () {
            expect(retryDelay(1)).toBe(500);
            expect(retryDelay(4)).toBe(2000);
            expect(retryDelay(10)).toBe(5000);
            expect(retryDelay(100000)).toBe(5000);
        });

        it('keeps reconnecting when redis cannot be reached', async function () {
            spyOn(logger, 'error');
            // nothing listens on port 1: each attempt is refused at once
            const client = createRedisClient('redis://127.0.0.1:1', 'test');
            client.retry_totaltime = 10 * 60 * 60 * 1000;

            await once(client, 'reconnecting');
            const attempts = client.attempts;
            client.end(false);

            expect(attempts).toBeGreaterThan(0);
            // the library would give up once this passed connect_timeout
            expect(client.retry_totaltime).toBeLessThan(10000);
            expect(logger.error).toHaveBeenCalledTimes(1);
            expect(logger.error.calls.argsFor(0)[0]).toContain('Redis (test) unavailable');
        });
    });

    describe('a lobby socket event handler that fails asynchronously', function () {
        it('is reported rather than left unhandled', async function () {
            spyOn(logger, 'info');
            spyOn(Sentry, 'captureException');
            const handlers = {};
            const ioSocket = {
                request: { user: { _id: 'u1', username: 'alice' } },
                on: (event, handler) => (handlers[event] = handler)
            };
            const socket = new Socket(ioSocket, {});
            const failure = new Error('database unavailable');
            socket.registerEvent('newgame', async () => {
                throw failure;
            });

            handlers.newgame('game details');
            await flush();

            expect(Sentry.captureException).toHaveBeenCalledWith(failure, {
                extra: { extra: ['game details'] }
            });
        });
    });

    describe('the game router', function () {
        function makeRouter() {
            const router = Object.create(GameRouter.prototype);
            router.workers = {};
            router.publisher = { connected: true, publish: () => {} };
            router.subscriber = { connected: true };
            router.emit = jasmine.createSpy('emit');
            return router;
        }

        it('does not time out the game nodes while it cannot reach redis', function () {
            const router = makeRouter();
            const longAgo = Date.now() - 10 * 60 * 1000;
            router.workers.node1 = { identity: 'node1', pingSent: longAgo, lastMessage: longAgo };
            router.publisher.connected = false;

            router.checkTimeouts();
            expect(router.emit).not.toHaveBeenCalled();
            expect(router.workers.node1.disconnected).toBeUndefined();

            // redis is back: the nodes are timed from now
            router.publisher.connected = true;
            router.checkTimeouts();
            expect(router.workers.node1.pingSent).toBeUndefined();
            router.checkTimeouts();
            expect(router.emit).not.toHaveBeenCalled();
        });

        it('still times out a node that stops answering', function () {
            const router = makeRouter();
            const longAgo = Date.now() - 10 * 60 * 1000;
            router.workers.node1 = { identity: 'node1', pingSent: longAgo, lastMessage: longAgo };

            router.checkTimeouts();

            expect(router.emit).toHaveBeenCalledWith('onWorkerTimedOut', 'node1');
        });

        it('logs a finished game it could not save and carries on', async function () {
            spyOn(logger, 'error');
            const router = makeRouter();
            const failure = async () => {
                throw new Error('database unavailable');
            };
            router.gameService = { update: failure };
            router.userService = { incrementGameCount: failure, recordRankedResult: failure };

            router.handleGameWin({
                gameId: 'g1',
                gameType: 'competitive',
                finishedAt: new Date(),
                solo: false,
                players: [{ name: 'alice' }, { name: 'bob' }]
            });
            await flush();

            expect(router.emit).toHaveBeenCalledWith('onGameFinished', 'g1');
            // the save, the ratings and each player's game count
            expect(logger.error).toHaveBeenCalledTimes(4);
        });
    });

    describe('the lobby', function () {
        it('names a user it cannot load from the database', async function () {
            spyOn(logger, 'error');
            const noop = () => {};
            jasmine.clock().install();
            const lobby = new Lobby(null, {
                io: { use: noop, on: noop, emit: noop },
                router: { on: noop, workers: {} },
                userService: {
                    on: noop,
                    getUserByUsername: async () => {
                        throw new Error('database unavailable');
                    }
                },
                deckService: {},
                cardService: {},
                configService: {}
            });
            jasmine.clock().uninstall();

            const user = await lobby.syncedUser('alice');

            expect(user.username).toBe('alice');
            expect(logger.error).toHaveBeenCalled();
        });
    });
});
