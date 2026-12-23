const { ObjectId } = require('mongodb');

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

    it('looks the user up by the ObjectId the id stands for', async function () {
        this.storedUser = { _id: 'user1', username: 'player1', settings: {}, permissions: {} };
        spyOn(this.service.users, 'findOne').and.callThrough();

        await this.service.getUserById('64b7f0c2a1b2c3d4e5f60718');

        const query = this.service.users.findOne.calls.mostRecent().args[0];
        expect(query._id).toBeInstanceOf(ObjectId);
        expect(query._id.toHexString()).toBe('64b7f0c2a1b2c3d4e5f60718');
    });
});

describe('AshesUserService setSupporterStatus', function () {
    // An in-memory stand-in for the users collection that applies $set the way MongoDB does,
    // including refusing to create a field inside null.
    function makeUsers(stored) {
        function matches(doc, query) {
            return Object.entries(query).every(([key, value]) => {
                if (value && value.$type === 'null') {
                    return doc[key] === null;
                }

                return doc[key] === value;
            });
        }

        return {
            updateOne: async (query, update) => {
                for (const doc of stored.filter((d) => matches(d, query)).slice(0, 1)) {
                    for (const [path, value] of Object.entries(update.$set)) {
                        const [field, subField] = path.split('.');
                        if (!subField) {
                            doc[field] = value;
                        } else if (doc[field] === null) {
                            throw new Error(
                                `Cannot create field '${subField}' in element {${field}: null}`
                            );
                        } else {
                            doc[field] = doc[field] || {};
                            doc[field][subField] = value;
                        }
                    }
                }
            }
        };
    }

    beforeEach(function () {
        this.service = Object.create(AshesUserService.prototype);
    });

    it('sets the supporter flag for an account whose permissions are null', async function () {
        const stored = [{ username: 'olduser', permissions: null }];
        this.service.users = makeUsers(stored);

        await this.service.setSupporterStatus({ username: 'olduser' }, true);

        expect(stored[0].permissions).toEqual({ isSupporter: true });
    });

    it('keeps the other permissions of an account', async function () {
        const stored = [{ username: 'player', permissions: { isContributor: true } }];
        this.service.users = makeUsers(stored);

        await this.service.setSupporterStatus({ username: 'player' }, true);

        expect(stored[0].permissions).toEqual({ isContributor: true, isSupporter: true });
    });
});

describe('User permissions', function () {
    const User = require('../../../server/models/User');

    it('keeps a permission set on an account whose permissions are null', function () {
        const user = new User({ _id: 'user1', username: 'olduser', permissions: null });

        user.permissions.isSupporter = true;

        expect(user.isSupporter).toBe(true);
        expect(user.getWireSafeDetails().permissions.isSupporter).toBe(true);
    });
});
