const net = require('net');
const { MongoClient } = require('mongodb');
const { keepReconnecting } = require('../../server/services/db');

// A port with nothing listening on it
function freePort() {
    return new Promise((resolve) => {
        const server = net.createServer();
        server.listen(0, '127.0.0.1', () => {
            const port = server.address().port;
            server.close(() => resolve(port));
        });
    });
}

describe('MongoDB reconnecting', function () {
    beforeEach(async function () {
        this.client = new MongoClient(`mongodb://127.0.0.1:${await freePort()}/test`, {
            serverSelectionTimeoutMS: 200
        });
        keepReconnecting(this.client, 50);
        this.users = this.client.db().collection('users');
    });

    afterEach(async function () {
        await this.client.close();
    });

    it('connects again after the first connection fails', async function () {
        await expectAsync(this.users.findOne({})).toBeRejectedWithError(/ECONNREFUSED/);

        spyOn(this.client, 'connect').and.callThrough();
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(this.client.connect).toHaveBeenCalled();
    });

    it('does not reconnect after the client is closed', async function () {
        await this.users.findOne({}).catch(() => {});
        spyOn(this.client, 'connect').and.callThrough();
        await this.client.close();
        await new Promise((resolve) => setTimeout(resolve, 100));

        expect(this.client.connect).not.toHaveBeenCalled();
    });
});
