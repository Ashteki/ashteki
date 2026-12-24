/*
 * Counts the custom chimera decks players have built (decks with mode 'chimera' in the decks
 * collection; the precon chimera decks are not stored there). Read only.
 *
 *   node server/scripts/chimeraDeckCount.js
 *
 * Reads MONGO_URL, or else the local database. Prints the total, how many players have one,
 * the decks per chimera, and the decks created per month.
 */
const { MongoClient } = require('mongodb');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
const client = new MongoClient(mongoUrl);

async function main() {
    const db = client.db();
    console.info('database:', db.databaseName);
    const decks = db.collection('decks');
    const query = { mode: 'chimera' };

    const total = await decks.countDocuments(query);
    const players = await decks.distinct('username', query);
    console.info('custom chimera decks:', total);
    console.info('players with one:', players.length);

    const byChimera = await decks
        .aggregate([
            { $match: query },
            { $unwind: { path: '$phoenixborn', preserveNullAndEmptyArrays: true } },
            { $group: { _id: '$phoenixborn.id', decks: { $sum: 1 } } },
            { $sort: { decks: -1 } }
        ])
        .toArray();
    console.info('\nby chimera:');
    for (const row of byChimera) {
        console.info(`  ${row._id || '(none)'}: ${row.decks}`);
    }

    const byMonth = await decks
        .aggregate([
            { $match: query },
            {
                $group: {
                    _id: {
                        $cond: [
                            { $eq: [{ $type: '$created' }, 'date'] },
                            { $dateToString: { format: '%Y-%m', date: '$created' } },
                            'unknown'
                        ]
                    },
                    decks: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ])
        .toArray();
    console.info('\ncreated per month:');
    for (const row of byMonth) {
        console.info(`  ${row._id}: ${row.decks}`);
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => client.close());
