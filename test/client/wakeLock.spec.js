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

    setVisible(visible) {
        this.visibilityState = visible ? 'visible' : 'hidden';
        this.emit('visibilitychange');
    }
}

function fakeNavigator({ refuse = false } = {}) {
    const nav = { locks: [] };
    nav.wakeLock = {
        request: async (type) => {
            if (refuse) {
                throw new Error('NotAllowedError');
            }

            const lock = { type, released: false, release: () => (lock.released = true) };
            nav.locks.push(lock);
            return lock;
        }
    };
    return nav;
}

describe('keepScreenOn', function () {
    let keepScreenOn;

    beforeAll(async function () {
        ({ keepScreenOn } = await import('../../client/wakeLock.mjs'));
    });

    beforeEach(function () {
        this.doc = new FakeDocument();
    });

    it('takes a screen lock and releases it when stopped', async function () {
        const nav = fakeNavigator();

        const stop = keepScreenOn(nav, this.doc);
        await nextTick();

        expect(nav.locks.length).toBe(1);
        expect(nav.locks[0].type).toBe('screen');

        stop();

        expect(nav.locks[0].released).toBe(true);
    });

    it('takes the lock again when the page is visible again', async function () {
        const nav = fakeNavigator();
        keepScreenOn(nav, this.doc);
        await nextTick();

        this.doc.setVisible(false);
        await nextTick();
        expect(nav.locks.length).toBe(1);

        this.doc.setVisible(true);
        await nextTick();
        expect(nav.locks.length).toBe(2);
    });

    it('releases a lock that arrives after stopping', async function () {
        const nav = fakeNavigator();

        const stop = keepScreenOn(nav, this.doc);
        stop();
        await nextTick();

        expect(nav.locks.every((lock) => lock.released)).toBe(true);
    });

    it('stops taking the lock after stopping', async function () {
        const nav = fakeNavigator();
        const stop = keepScreenOn(nav, this.doc);
        await nextTick();
        stop();

        this.doc.setVisible(true);
        await nextTick();

        expect(nav.locks.length).toBe(1);
        expect(this.doc.listenerCount('visibilitychange')).toBe(0);
    });

    it('does nothing without the Wake Lock API', function () {
        const stop = keepScreenOn({}, this.doc);

        expect(() => stop()).not.toThrow();
        expect(this.doc.listenerCount('visibilitychange')).toBe(0);
    });

    it('carries on when the browser refuses the lock', async function () {
        keepScreenOn(fakeNavigator({ refuse: true }), this.doc);

        await expectAsync(nextTick()).toBeResolved();
    });
});
