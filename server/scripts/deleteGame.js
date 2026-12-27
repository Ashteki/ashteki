// Deletes a game by its _id. Refuses a league game: those are kept for good.
const { MongoClient, ObjectId } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const { isLeagueGame } = require('../leagueGames.js');

async function deleteGame(db, id) {
    const games = db.collection('games');
    const game = await games.findOne({ _id: new ObjectId(id) });
    if (!game) {
        return 'no such game';
    }

    if (isLeagueGame(game)) {
        return 'not deleted: it is a league game';
    }

    await games.deleteOne({ _id: game._id });
    return 'deleted';
}

async function main() {
    const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
    console.log('attached to: ' + hideCredentials(mongoUrl));
    const client = new MongoClient(mongoUrl);
    console.log('deleting game: ' + process.argv[2]);
    try {
        console.log(await deleteGame(client.db(), process.argv[2]));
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

module.exports = { deleteGame };
