const { ObjectId } = require('mongodb');

const { getDb, toObjectId } = require('../../../server/services/db');

describe('db toObjectId', function () {
    it('turns a 24 character hex string into an ObjectId', function () {
        const id = toObjectId('64B7F0C2A1B2C3D4E5F60718');

        expect(id).toBeInstanceOf(ObjectId);
        expect(id.toHexString()).toBe('64b7f0c2a1b2c3d4e5f60718');
    });

    it('leaves an ObjectId as it is', function () {
        const id = new ObjectId();

        expect(toObjectId(id)).toBe(id);
    });

    it('leaves an id that cannot be an ObjectId as it is', function () {
        expect(toObjectId('123')).toBe('123');
        expect(toObjectId('not a hex id at all, 24 c')).toBe('not a hex id at all, 24 c');
        expect(toObjectId(undefined)).toBeUndefined();
    });
});

describe('db getDb', function () {
    it('shares one client between the services using a database', function () {
        const a = getDb('mongodb://127.0.0.1:27017/dbspec');
        const b = getDb('mongodb://127.0.0.1:27017/dbspec');

        expect(a.client === b.client).toBeTrue();
        expect(a.databaseName).toBe('dbspec');
    });

    it('refuses a missing URL', function () {
        expect(() => getDb(undefined)).toThrowError(/No MongoDB connection URL/);
    });
});
