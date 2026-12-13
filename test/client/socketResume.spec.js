const { promisify } = require('util');
const { EventEmitter } = require('events');

const nextTick = promisify(setImmediate);

class FakeDocument extends EventEmitter {
    constructor() {
        super();
        this.visibilityState = 'visible';
    }

    addEventListener(name, fn) {
        this.on(name, fn);
    }

    removeEventListener(name, fn) {
        this.off(name, fn);
    }

    show() {
        this.visibilityState = 'visible';
        this.emit('visibilitychange');
    }

    hide() {
        this.visibilityState = 'hidden';
        this.emit('visibilitychange');
    }
}

// Answers pings at once, or fails them as timed out.
class FakeSocket {
    constructor({ connected = true, answers = true } = {}) {
        this.connected = connected;
        this.answers = answers;
        this.pings = 0;
        this.io = { engine: { close: jasmine.createSpy('close') } };
    }

    timeout() {
        return {
            emit: (event, callback) => {
                this.pings++;
                setImmediate(() => callback(this.answers ? null : new Error('timeout')));
            }
        };
    }
}

describe('watchSocketOnResume', function () {
    let watchSocketOnResume;

    beforeAll(async function () {
        ({ watchSocketOnResume } = await import('../../client/socketResume.mjs'));
    });

    beforeEach(function () {
        this.doc = new FakeDocument();
        this.current = true;
        this.watch = (socket) =>
            watchSocketOnResume(this.doc, socket, { isCurrent: () => this.current });
    });

    it('pings when the page is visible again and keeps a socket that answers', async function () {
        const socket = new FakeSocket();
        this.watch(socket);

        this.doc.hide();
        this.doc.show();
        await nextTick();

        expect(socket.pings).toBe(1);
        expect(socket.io.engine.close).not.toHaveBeenCalled();
    });

    it('drops a socket that does not answer, so socket.io reconnects', async function () {
        const socket = new FakeSocket({ answers: false });
        this.watch(socket);

        this.doc.show();
        await nextTick();

        expect(socket.io.engine.close).toHaveBeenCalled();
    });

    it('does nothing when the page is hidden', function () {
        const socket = new FakeSocket();
        this.watch(socket);

        this.doc.hide();

        expect(socket.pings).toBe(0);
    });

    it('leaves a socket that is not connected to socket.io', function () {
        const socket = new FakeSocket({ connected: false });
        this.watch(socket);

        this.doc.show();

        expect(socket.pings).toBe(0);
    });

    it('stops watching once the socket is no longer current', function () {
        const socket = new FakeSocket();
        this.watch(socket);

        this.current = false;
        this.doc.show();
        this.current = true;
        this.doc.show();

        expect(socket.pings).toBe(0);
        expect(this.doc.listenerCount('visibilitychange')).toBe(0);
    });

    it('stops watching when told to', function () {
        const socket = new FakeSocket();
        const stop = this.watch(socket);

        stop();
        this.doc.show();

        expect(socket.pings).toBe(0);
    });
});
