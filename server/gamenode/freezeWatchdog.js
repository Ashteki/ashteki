// The thread NodeMonitor starts to watch the game node's main one. It hears from that every
// second, and when it doesn't, writes what the node was doing and its call stack to stderr. It
// writes there itself, as console and the log go by way of the main thread.
const fs = require('fs');
const inspector = require('inspector');
const { parentPort, workerData } = require('worker_threads');

const { freezeMs, beatMs } = workerData;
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

// Stops the main thread for a moment, wherever it is, to read its call stack
function readStack(done) {
    const session = new inspector.Session();
    const urls = new Map();
    let finished = false;
    const finish = (text) => {
        if (!finished) {
            finished = true;
            clearTimeout(timer);
            // this also lets the main thread go on, if it is stopped
            session.disconnect();
            done(text);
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
            const name = frame.functionName || '(anonymous)';
            return `    at ${name} (${frame.url || urls.get(scriptId) || '?'}:${lineNumber + 1})`;
        });
        finish(frames.join('\n'));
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
        readStack((stack) => write(`WATCHDOG: call stack\n${stack}`));
    } catch (err) {
        write(`WATCHDOG: could not read the call stack: ${err.message}`);
    }
}, beatMs);
