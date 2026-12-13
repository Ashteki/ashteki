/**
 * Keeps the screen on, for example during a game, so a phone doesn't sleep while the player is
 * thinking. Browsers drop the lock when the page is hidden, so it is taken again when the page is
 * visible. Does nothing where the Screen Wake Lock API is missing, which includes pages served
 * over plain http other than localhost.
 * @param {Navigator} nav
 * @param {Document} doc
 * @returns {() => void} releases the lock and stops taking it again
 */
export function keepScreenOn(nav, doc) {
    if (!nav.wakeLock) {
        return () => {};
    }

    let sentinel;
    let stopped = false;

    const request = async () => {
        if (stopped || doc.visibilityState !== 'visible') {
            return;
        }

        try {
            const lock = await nav.wakeLock.request('screen');
            if (stopped) {
                lock.release();
            } else {
                sentinel = lock;
            }
        } catch {
            // Refused, e.g. low battery or a browser setting: the screen can sleep as usual.
        }
    };

    doc.addEventListener('visibilitychange', request);
    request();

    return () => {
        stopped = true;
        doc.removeEventListener('visibilitychange', request);
        if (sentinel) {
            sentinel.release();
            sentinel = undefined;
        }
    };
}
