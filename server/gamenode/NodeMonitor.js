const fs = require('fs');
const path = require('path');
const v8 = require('v8');
const { monitorEventLoopDelay } = require('perf_hooks');
const { Worker } = require('worker_threads');
const Sentry = require('@sentry/node');

const logger = require('../log');

const STATUS_MS = 60 * 1000;
const BEAT_MS = 1000;
// how long the node can be busy with one thing before the watchdog reports it
const FREEZE_MS = 10 * 1000;
// work that takes this long is logged when it ends
const SLOW_MS = 1000;
// how full the heap is when it is reported, and below what it can be reported again
const HEAP_HIGH = 0.85;
const HEAP_NORMAL = 0.7;

const mb = (bytes) => Math.round(bytes / 1024 / 1024);

/**
 * Logs what shows why a game node died, as a node that runs out of memory or is stuck in a loop
 * can't say so itself: every minute its memory, CPU and games, anything slow, and, from a thread
 * of its own (freezeWatchdog.js), what it was doing and where in the code when it froze. A freeze
 * and a nearly full heap are reported to Sentry too.
 */
class NodeMonitor {
    /**
     * @param {() => object[]} getGames - the games on the node
     * @param {object} [options] - the times are for tests
     * @param {object} [options.sentry] - what Sentry was started with, for the watchdog to use
     */
    constructor(
        getGames,
        { freezeMs = FREEZE_MS, beatMs = BEAT_MS, slowMs = SLOW_MS, sentry } = {}
    ) {
        this.getGames = getGames;
        this.sentry = sentry;
        this.heapReported = false;
        this.freezeMs = freezeMs;
        this.beatMs = beatMs;
        this.slowMs = slowMs;
        this.activity = null;
    }

    start() {
        this.cpu = process.cpuUsage();
        this.cpuAt = Date.now();
        this.delay = monitorEventLoopDelay();
        this.delay.enable();
        setInterval(() => logger.info(this.status()), STATUS_MS).unref();

        this.watchdog = new Worker(path.join(__dirname, 'freezeWatchdog.js'), {
            workerData: { freezeMs: this.freezeMs, beatMs: this.beatMs, sentry: this.sentry }
        });
        // without it the node plays on
        this.watchdog.on('error', (err) => {
            this.watchdog = undefined;
            logger.error('The freeze watchdog stopped', err);
        });
        this.watchdog.unref();
        setInterval(() => {
            this.tellWatchdog();
            this.checkHeap();
        }, this.beatMs).unref();

        // the log's own output may not be written before the process has gone
        process.on('exit', (code) =>
            fs.writeSync(2, `Game node exiting with code ${code}. ${this.status()}\n`)
        );

        const limit = process.constrainedMemory?.();
        logger.info(
            `Monitoring the node: heap limit ${mb(v8.getHeapStatistics().heap_size_limit)} MB, ` +
                // a number too big to be a real limit means that there is none
                `memory limit ${limit && limit < 2 ** 50 ? `${mb(limit)} MB` : 'unknown'}`
        );
    }

    tellWatchdog() {
        this.watchdog?.postMessage(this.activity);
    }

    // Reports a nearly full heap once, while the node can still say so
    checkHeap({ used_heap_size: used, heap_size_limit: limit } = v8.getHeapStatistics()) {
        if (used < limit * HEAP_NORMAL) {
            this.heapReported = false;
        }

        if (this.heapReported || used < limit * HEAP_HIGH) {
            return;
        }

        this.heapReported = true;
        logger.warn(`The heap is nearly full: ${mb(used)} of ${mb(limit)} MB`);
        const games = this.getGames();
        Sentry.captureMessage('Game node heap nearly full', {
            level: 'fatal',
            extra: {
                heap: `${mb(used)} of ${mb(limit)} MB`,
                gameCount: games.length,
                games: games
                    .map(
                        (game) =>
                            `${game.id}: round ${game.round}, ` +
                            `${game.gameChat?.messages.length || 0} messages`
                    )
                    .join('\n')
            }
        });
    }

    /**
     * Runs func, letting the watchdog know what it is in case it never ends.
     * @param {string} activity - what it is, for the log
     * @param {() => any} func
     */
    run(activity, func) {
        const outer = this.activity;
        const startedAt = Date.now();
        this.activity = activity;
        this.tellWatchdog();
        try {
            return func();
        } finally {
            this.activity = outer;
            this.tellWatchdog();
            const ms = Date.now() - startedAt;
            if (ms >= this.slowMs) {
                logger.warn(`Slow: ${activity} took ${ms} ms`);
            }
        }
    }

    status() {
        const memory = process.memoryUsage();
        const now = Date.now();
        const cpu = process.cpuUsage(this.cpu);
        const elapsed = Math.max(now - (this.cpuAt ?? now), 1);
        const cpuPercent = Math.round((cpu.user + cpu.system) / 10 / elapsed);
        const longestWait = this.delay ? Math.round(this.delay.max / 1e6) : 0;
        this.cpu = process.cpuUsage();
        this.cpuAt = now;
        this.delay?.reset();

        const games = this.getGames();
        const messages = games.map((game) => game.gameChat?.messages.length || 0);
        return (
            `Node status: ${games.length} games, rss ${mb(memory.rss)} MB, ` +
            `heap ${mb(memory.heapUsed)} of ${mb(v8.getHeapStatistics().heap_size_limit)} MB, ` +
            `external ${mb(memory.external)} MB, cpu ${cpuPercent}%, ` +
            `longest wait ${longestWait} ms, longest chat ${Math.max(0, ...messages)} messages`
        );
    }
}

module.exports = NodeMonitor;
