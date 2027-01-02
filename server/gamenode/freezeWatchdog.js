// The thread NodeMonitor starts to watch the game node's main one. It hears from that every
// second, and when it doesn't, writes what the node was doing and its call stack to stderr. It
// writes there itself, as console and the log go by way of the main thread. It also sends the
// freeze to Sentry, with a client of its own, as the main thread's can't send while it is frozen.
const fs = require('fs');
const inspector = require('inspector');
const { parentPort, workerData } = require('worker_threads');

const { freezeMs, beatMs, sentry } = workerData;
const MOST_FRAMES = 40;
const STACK_WAIT_MS = 5000;

let activity = null;
let lastBeat = Date.now();
let lastCheck = Date.now();
let nextReport = freezeMs;

const write = (text) => fs.writeSync(2, `${new Date().toISOString()} ${text}\n`);

parentPort.on('message', (message) => {
    if (nextReport > freezeMs) {
        const seconds = Math.round((Date.now() - lastBeat) / 1000);
        write(`WATCHDOG: the game node is running again after ${seconds}s`);
    }

    activity = message;
    lastBeat = Date.now();
    nextReport = freezeMs;
});

let Sentry;

// Loaded at the first freeze, as it takes memory that the games can use
function getSentry() {
    if (!Sentry) {
        Sentry = require('@sentry/node');
        // only what is sent here: the main thread's client has the process's own errors
        Sentry.init({ ...sentry, defaultIntegrations: false });
    }

    return Sentry;
}

/**
 * @param {string} doing
 * @param {number} frozenFor - ms
 * @param {number} rss - MB
 * @param {{ name: string, url: string, line: number }[]} frames - innermost first, maybe none
 */
function sendToSentry(doing, frozenFor, rss, frames) {
    if (!sentry?.dsn) {
        return;
    }

    try {
        getSentry().captureEvent({
            level: 'fatal',
            exception: {
                values: [
                    {
                        type: 'GameNodeFrozen',
                        value: `Frozen while doing: ${doing}`,
                        mechanism: { type: 'watchdog', handled: false },
                        // Sentry has the innermost last
                        stacktrace: frames.length && {
                            frames: [...frames].reverse().map(({ name, url, line }) => ({
                                function: name,
                                filename: url.replace(/^file:\/\//, ''),
                                lineno: line,
                                in_app: !/^node:|node_modules/.test(url)
                            }))
                        }
                    }
                ]
            },
            // without a call stack they would be grouped by the text, each game on its own
            ...(!frames.length && { fingerprint: ['game-node-frozen'] }),
            extra: { doing, frozenSeconds: Math.round(frozenFor / 1000), rss: `${rss} MB` }
        });
    } catch (err) {
        write(`WATCHDOG: could not report to Sentry: ${err.message}`);
    }
}

// Stops the main thread for a moment, wherever it is, to read its call stack
function readStack(done) {
    const session = new inspector.Session();
    const urls = new Map();
    let finished = false;
    const finish = (text, frames = []) => {
        if (!finished) {
            finished = true;
            clearTimeout(timer);
            // this also lets the main thread go on, if it is stopped
            session.disconnect();
            done(text, frames);
        }
    };
    // collecting garbage, for one, can't be interrupted
    const timer = setTimeout(
        () => finish('    (no call stack: the main thread did not stop)'),
        STACK_WAIT_MS
    );

    session.connectToMainThread();
    session.on('Debugger.scriptParsed', ({ params }) => urls.set(params.scriptId, params.url));
    session.on('Debugger.paused', ({ params }) => {
        const frames = params.callFrames.slice(0, MOST_FRAMES).map((frame) => {
            const { scriptId, lineNumber } = frame.location;
            return {
                name: frame.functionName || '(anonymous)',
                url: frame.url || urls.get(scriptId) || '?',
                line: lineNumber + 1
            };
        });
        finish(
            frames.map(({ name, url, line }) => `    at ${name} (${url}:${line})`).join('\n'),
            frames
        );
    });
    session.post('Debugger.enable', (err) => {
        if (err) {
            finish(`    (no call stack: ${err.message})`);
            return;
        }

        session.post('Debugger.pause');
    });
}

setInterval(() => {
    const now = Date.now();
    // this thread stopped too, as when a computer sleeps: start again from now
    if (now - lastCheck > freezeMs / 2 + beatMs) {
        lastBeat = now;
    }

    lastCheck = now;
    const frozenFor = now - lastBeat;
    if (frozenFor < nextReport) {
        return;
    }

    // again after twice as long, as the stack may differ
    nextReport = frozenFor * 2;
    const rss = Math.round(process.memoryUsage().rss / 1024 / 1024);
    const doing = activity || 'nothing known (a timer or garbage collection)';
    write(
        `WATCHDOG: the game node has been frozen for ${Math.round(frozenFor / 1000)}s, ` +
            `rss ${rss} MB. Doing: ${doing}`
    );
    try {
        readStack((stack, frames) => {
            write(`WATCHDOG: call stack\n${stack}`);
            sendToSentry(doing, frozenFor, rss, frames);
        });
    } catch (err) {
        write(`WATCHDOG: could not read the call stack: ${err.message}`);
    }
}, beatMs);
