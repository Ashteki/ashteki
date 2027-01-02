const { spawn, spawnSync } = require('child_process');
const http = require('http');
const path = require('path');
const Sentry = require('@sentry/node');

const NodeMonitor = require('../../../server/gamenode/NodeMonitor');
const logger = require('../../../server/log');

describe('NodeMonitor', function () {
    it('reports memory, cpu, the number of games and the longest chat', function () {
        const games = [{ gameChat: { messages: [1, 2, 3] } }, { gameChat: { messages: [1] } }, {}];
        const status = new NodeMonitor(() => games).status();

        expect(status).toMatch(/^Node status: 3 games, rss \d+ MB, heap \d+ of \d+ MB/);
        expect(status).toMatch(/cpu \d+%/);
        expect(status).toContain('longest chat 3 messages');
    });

    it('returns what it runs returns, passes on its error, and then knows of no activity', function () {
        const monitor = new NodeMonitor(() => []);

        expect(monitor.run('outer', () => monitor.run('inner', () => monitor.activity))).toBe(
            'inner'
        );
        expect(() =>
            monitor.run('broken', () => {
                throw new Error('broken');
            })
        ).toThrowError('broken');
        expect(monitor.activity).toBe(null);
    });

    it('logs what takes long', function () {
        spyOn(logger, 'warn');
        new NodeMonitor(() => []).run('a quick move', () => {});
        expect(logger.warn).not.toHaveBeenCalled();

        new NodeMonitor(() => [], { slowMs: 0 }).run('a slow move', () => {});
        expect(logger.warn).toHaveBeenCalledWith(jasmine.stringMatching('Slow: a slow move'));
    });

    it('says what a frozen node is doing, with its call stack, and when it goes on', function () {
        // a process of its own, as it has to freeze
        const script = `
            const NodeMonitor = require('./server/gamenode/NodeMonitor');
            const monitor = new NodeMonitor(() => [], { freezeMs: 500, beatMs: 50 });
            monitor.start();
            function neverEndingCard() {
                const startedAt = Date.now();
                while (Date.now() - startedAt < 3000);
            }
            setTimeout(() => monitor.run('cardClicked in game 1', neverEndingCard), 1000);
            setTimeout(() => process.exit(3), 4500);
        `;
        const { stderr, status } = spawnSync(process.execPath, ['-e', script], {
            cwd: path.join(__dirname, '../../..'),
            encoding: 'utf8',
            timeout: 30000
        });

        expect(stderr).toMatch(/WATCHDOG: the game node has been frozen.*cardClicked in game 1/);
        expect(stderr).toMatch(/WATCHDOG: call stack\n\s+at neverEndingCard/);
        expect(stderr).toContain('WATCHDOG: the game node is running again');
        expect(stderr).toContain('Game node exiting with code 3. Node status: 0 games');
        expect(status).toBe(3);
    }, 35000);

    it('reports a nearly full heap once, and again after it has emptied', function () {
        spyOn(logger, 'warn');
        const capture = spyOn(Sentry, 'captureMessage');
        const monitor = new NodeMonitor(() => [{ id: 'game1', round: 3 }]);
        const check = (used) => monitor.checkHeap({ used_heap_size: used, heap_size_limit: 100 });

        check(80);
        expect(capture).not.toHaveBeenCalled();
        check(90);
        check(75);
        check(95);
        expect(capture).toHaveBeenCalledTimes(1);
        expect(capture.calls.mostRecent().args[1].extra.games).toContain('game1: round 3');
        check(50);
        check(90);
        expect(capture).toHaveBeenCalledTimes(2);
    });

    it('sends a freeze to Sentry while the node is still frozen', async function () {
        const received = [];
        const sentry = http.createServer((req, res) => {
            let body = '';
            req.on('data', (chunk) => (body += chunk));
            req.on('end', () => {
                received.push(body);
                res.end('{}');
            });
        });
        await new Promise((resolve) => sentry.listen(0, '127.0.0.1', resolve));

        // it never stops by itself, so what arrives was sent during the freeze
        const script = `
            const NodeMonitor = require('./server/gamenode/NodeMonitor');
            const monitor = new NodeMonitor(() => [], {
                freezeMs: 500,
                beatMs: 50,
                sentry: {
                    dsn: 'http://key@127.0.0.1:${sentry.address().port}/1',
                    serverName: 'node1',
                    initialScope: { tags: { process: 'gamenode' } }
                }
            });
            monitor.start();
            function neverEndingCard() {
                while (true);
            }
            setTimeout(() => monitor.run('cardClicked in game 1', neverEndingCard), 1000);
        `;
        const child = spawn(process.execPath, ['-e', script], {
            cwd: path.join(__dirname, '../../..'),
            stdio: 'ignore'
        });
        try {
            const deadline = Date.now() + 25000;
            while (!received.length && Date.now() < deadline) {
                await new Promise((resolve) => setTimeout(resolve, 50));
            }
        } finally {
            child.kill('SIGKILL');
            sentry.closeAllConnections();
            sentry.close();
        }

        expect(received.length).toBeGreaterThan(0);
        // an envelope: its header, the event's header and the event, a line each
        const event = JSON.parse((received[0] || '').split('\n')[2] || '{}');
        const [error] = event.exception?.values || [];
        expect(error?.type).toBe('GameNodeFrozen');
        expect(error?.value).toContain('cardClicked in game 1');
        expect(error?.stacktrace.frames.at(-1).function).toBe('neverEndingCard');
        expect(event.level).toBe('fatal');
        expect(event.server_name).toBe('node1');
        expect(event.tags).toEqual({ process: 'gamenode' });
    }, 35000);
});
