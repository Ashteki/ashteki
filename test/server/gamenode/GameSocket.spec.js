const GameSocket = require('../../../server/gamenode/gamesocket');

describe('GameSocket', function () {
    beforeEach(function () {
        // Skip the constructor: it connects to Redis.
        this.socket = Object.create(GameSocket.prototype);
        this.socket.nodeName = 'node1';
        spyOn(process, 'exit');
    });

    describe('when the lobby sends RESTART', function () {
        it('exits so the host starts the node again', function () {
            this.socket.onMessage('node1', JSON.stringify({ command: 'RESTART' }));

            expect(process.exit).toHaveBeenCalledWith(1);
        });

        it('also restarts when sent to all nodes', function () {
            this.socket.onMessage('allnodes', JSON.stringify({ command: 'RESTART' }));

            expect(process.exit).toHaveBeenCalledWith(1);
        });

        it('ignores a restart meant for another node', function () {
            this.socket.onMessage('node2', JSON.stringify({ command: 'RESTART' }));

            expect(process.exit).not.toHaveBeenCalled();
        });
    });
});
