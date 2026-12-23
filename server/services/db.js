const { MongoClient, ObjectId } = require('mongodb');

// One MongoClient, and so one connection pool, per database URL, shared by every service. A
// client connects on its first operation and reconnects by itself after an outage; until then
// operations fail after the driver's server selection timeout, and the callers log the error.
const clients = new Map();

function getDb(url) {
    if (!url) {
        throw new Error('No MongoDB connection URL');
    }

    let client = clients.get(url);
    if (!client) {
        client = new MongoClient(url);
        clients.set(url, client);
    }

    // the database named in the URL, or else 'test'
    return client.db();
}

// The site's database: MONGO_URL, or else the config's `mongo`
function mainDb(configService) {
    return getDb(process.env.MONGO_URL || configService.getValue('mongo'));
}

// The league bot's database, holding the league pairings
function leagueDb(configService) {
    return getDb(process.env.LEAGUEDB_URL || configService.getValue('leaguedb'));
}

/**
 * An id as stored in _id: a 24 character hex string becomes an ObjectId, anything else (an
 * ObjectId already, or an id that can't be one, which then finds nothing) is left as it is.
 */
function toObjectId(id) {
    if (typeof id === 'string' && /^[0-9a-f]{24}$/i.test(id)) {
        return new ObjectId(id);
    }

    return id;
}

module.exports = { getDb, mainDb, leagueDb, toObjectId };
