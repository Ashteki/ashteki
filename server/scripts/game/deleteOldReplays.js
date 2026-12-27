/**
 * Deletes the replays older than 3 months, and marks their games as having none. League games
 * keep theirs for good.
 *
 *   node server/scripts/game/deleteOldReplays.js
 *
 * The database is MONGO_URL.
 */
const { MongoClient } = require('mongodb');
const dayjs = require('dayjs');
const hideCredentials = require('../hideCredentials.js');
const { leagueGameQuery } = require('../../leagueGames.js');

async function deleteOldReplays(db, before) {
    const games = db.collection('games');
    // first, so that nothing is deleted if the league games can't be read
    const leagueGames = await games
        .find(leagueGameQuery, { projection: { _id: 0, gameId: 1 } })
        .toArray();
    const keep = leagueGames.map((game) => game.gameId).filter((gameId) => gameId);

    const { deletedCount } = await db
        .collection('replays')
        .deleteMany({ timeStamp: { $lt: before }, gameId: { $nin: keep } });
    const { modifiedCount } = await games.updateMany(
        { saveReplay: true, startedAt: { $lt: before }, $nor: [leagueGameQuery] },
        { $set: { saveReplay: false } }
    );

    return { kept: keep.length, deletedCount, modifiedCount };
}

async function main() {
    const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
    console.log('attached to: ' + hideCredentials(mongoUrl));
    const client = new MongoClient(mongoUrl);
    const before = dayjs().subtract(3, 'months');

    console.log('deleting old replays: ' + before.format('YYYY-MM-DD'));
    try {
        const result = await deleteOldReplays(client.db(), before.toDate());
        console.log(`left alone: the replays of ${result.kept} league games`);
        console.log(`deleted ${result.deletedCount} replay documents`);
        console.log(`updated ${result.modifiedCount} games`);
    } finally {
        await client.close();
    }
}

if (require.main === module) {
    main().catch((err) => {
        console.error(err);
        process.exitCode = 1;
    });
}

module.exports = { deleteOldReplays };
