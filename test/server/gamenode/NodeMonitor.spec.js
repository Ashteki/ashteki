const { spawnSync } = require('child_process');
const path = require('path');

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
});
