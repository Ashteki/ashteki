const EventEmitter = require('events');
const { setImmediate: flush } = require('timers/promises');
const Sentry = require('@sentry/node');
const logger = require('../../server/log');
const { createRedisClient, retryDelay, subscribe } = require('../../server/redisClient');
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

        it('keeps reconnecting when redis cannot be reached, logging it once', async function () {
            spyOn(logger, 'error');
            // nothing listens on port 1: each attempt is refused at once
            const client = createRedisClient('redis://127.0.0.1:1', 'test');

            // (events.once would reject on the 'error' each failed attempt emits)
            await new Promise((resolve) => {
                let attempts = 0;
                client.on('reconnecting', () => ++attempts === 2 && resolve());
            });
            const stillTrying = client.isOpen;
            client.destroy();

            expect(stillTrying).toBe(true);
            expect(client.isReady).toBe(false);
            expect(logger.error).toHaveBeenCalledTimes(1);
            expect(logger.error.calls.argsFor(0)[0]).toContain('Redis (test) unavailable');
        });
    });

    describe('a subscription', function () {
        function fakeSubscriber() {
            const client = new EventEmitter();
            client.isReady = false;
            client.subscribe = jasmine.createSpy('subscribe').and.resolveTo();
            return client;
        }

        it('says hello once subscribed, and again each time the client reconnects', async function () {
            const client = fakeSubscriber();
            const onMessage = () => {};
            const hello = jasmine.createSpy('hello');

            subscribe(client, ['a', 'b'], onMessage, hello);
            // the first connection is ready before the subscription is confirmed
            client.emit('ready');
            expect(hello).not.toHaveBeenCalled();

            await flush();
            expect(client.subscribe).toHaveBeenCalledWith(['a', 'b'], onMessage);
            expect(hello).toHaveBeenCalledTimes(1);

            // after a reconnection the client subscribes again before it is ready
            client.emit('ready');
            expect(hello).toHaveBeenCalledTimes(2);
        });

        it('says hello once when the subscription is confirmed before the first ready', async function () {
            const client = fakeSubscriber();
            const hello = jasmine.createSpy('hello');

            subscribe(client, ['a'], () => {}, hello);
            await flush();
            client.emit('ready');

            expect(hello).toHaveBeenCalledTimes(1);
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

    describe('a lobby socket event sent before the login is looked up', function () {
        beforeEach(function () {
            const handlers = {};
            this.handlers = handlers;
            this.socket = new Socket(
                { request: {}, on: (event, handler) => (handlers[event] = handler) },
                {}
            );
            this.play = jasmine.createSpy('playmatch');
            this.socket.registerEvent('playmatch', this.play);
        });

        it('is handled once the user is known', async function () {
            this.handlers.playmatch('match1');
            expect(this.play).not.toHaveBeenCalled();

            const lobby = Object.create(Lobby.prototype);
            lobby.sockets = { [this.socket.id]: this.socket };
            lobby.doPostAuth = async () => {};
            this.socket.user = { username: 'alice' };
            await lobby.logIn(this.socket);
            await lobby.logIn(this.socket);

            expect(this.play).toHaveBeenCalledOnceWith(this.socket, 'match1');
        });

        it('is forgotten if the login comes much later', function () {
            const now = Date.now();
            const clock = spyOn(Date, 'now').and.returnValue(now);
            this.handlers.playmatch('match1');
            clock.and.returnValue(now + 60000);
            this.socket.user = { username: 'alice' };
            this.socket.handleWaiting();

            expect(this.play).not.toHaveBeenCalled();
        });
    });

    describe('the game router', function () {
        function makeRouter() {
            const router = Object.create(GameRouter.prototype);
            router.workers = {};
            router.publisher = { isReady: true, publish: async () => {} };
            router.subscriber = { isReady: true };
            router.emit = jasmine.createSpy('emit');
            return router;
        }

        it('does not time out the game nodes while it cannot reach redis', function () {
            const router = makeRouter();
            const longAgo = Date.now() - 10 * 60 * 1000;
            router.workers.node1 = { identity: 'node1', pingSent: longAgo, lastMessage: longAgo };
            router.publisher.isReady = false;

            router.checkTimeouts();
            expect(router.emit).not.toHaveBeenCalled();
            expect(router.workers.node1.disconnected).toBeUndefined();

            // redis is back: the nodes are timed from now
            router.publisher.isReady = true;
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
