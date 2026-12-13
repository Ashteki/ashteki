const AshesUserService = require('../../../server/services/AshesUserService');

describe('AshesUserService getUserById', function () {
    beforeEach(function () {
        // Skip the constructor, which connects to MongoDB.
        this.service = Object.create(AshesUserService.prototype);
        this.service.users = { findOne: async () => this.storedUser };
        this.service.getRefreshTokens = async () => [{ id: 'token1' }];
        this.service.getBlocklist = async () => ['someone'];
    });

    it('returns the user with their tokens and block list', async function () {
        this.storedUser = { _id: 'user1', username: 'player1', settings: {}, permissions: {} };

        const user = await this.service.getUserById('user1');

        expect(user.username).toBe('player1');
        expect(user.tokens).toEqual([{ id: 'token1' }]);
        expect(user.blockList).toEqual(['someone']);
    });

    it('returns null when there is no user with that id', async function () {
        this.storedUser = null;

        expect(await this.service.getUserById('missing')).toBeNull();
    });
});
