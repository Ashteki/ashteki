/**
 * Phones suspend pages in the background, which can leave a socket that looks connected but is
 * dead until the server's ping timeout (up to about 40 seconds). When the page is visible again,
 * ping the server; with no answer in time, drop the connection so socket.io reconnects now.
 * A socket that isn't connected is left alone: socket.io is already reconnecting it, or the
 * server closed it on purpose.
 * @param {Document} doc
 * @param {import('socket.io-client').Socket} socket
 * @param {object} options
 * @param {() => boolean} options.isCurrent false once the socket is closed or replaced; the
 * listener then removes itself
 * @param {number} [options.timeout] milliseconds to wait for the answer
 * @returns {() => void} stops watching
 */
export function watchSocketOnResume(doc, socket, { isCurrent, timeout = 3000 }) {
    const stop = () => doc.removeEventListener('visibilitychange', onVisibilityChange);

    function onVisibilityChange() {
        if (doc.visibilityState !== 'visible') {
            return;
        }

        if (!isCurrent()) {
            stop();
            return;
        }

        if (!socket.connected) {
            return;
        }

        socket.timeout(timeout).emit('ping', (err) => {
            if (err && socket.connected) {
                socket.io.engine.close();
            }
        });
    }

    doc.addEventListener('visibilitychange', onVisibilityChange);

    return stop;
}
