const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
if (process.argv[3] !== '') {
    const oldName = process.argv[2];
    const newName = process.argv[3];
    const client = new MongoClient(mongoUrl);
    const db = client.db();
    console.log('updating username: ' + oldName + ' to: ' + newName);
    const collection = db.collection('users');
    collection
        .updateOne(
            { username: oldName },
            {
                $set: {
                    username: process.argv[3]
                }
            }
        )
        .then((result) => {
            // Updated the document with the field a equal to 2
            console.log(result);
        });
    // .then(() => client.close());

    console.log('updating game for player: ' + oldName + ' to: ' + newName);
    const colGames = db.collection('games');
    colGames
        .updateMany({ 'players.name': oldName }, { $set: { 'players.$.name': newName } })
        .then((result) => {
            // Updated the document with the field a equal to 2
            console.log(result);
        });
    // .then(() => client.close());

    console.log('updating game winner for player: ' + oldName + ' to: ' + newName);
    const colGames2 = db.collection('games');
    colGames2.updateMany({ winner: oldName }, { $set: { winner: newName } }).then((result) => {
        // Updated the document with the field a equal to 2
        console.log(result);
    });
    // .then(() => client.close());

    console.log('updating deck username for : ' + oldName + ' to: ' + newName);
    const coldecks = db.collection('decks');
    coldecks
        .updateMany({ username: oldName }, { $set: { username: newName } })
        .then((result) => {
            // Updated the document with the field a equal to 2
            console.log(result);
        })
        // the decks kept on league games
        .then(() =>
            colGames.updateMany(
                { 'decks.player': oldName },
                { $set: { 'decks.$.player': newName } }
            )
        )
        .then((result) => console.log(result))
        // the leagues' and tournaments' records
        .then(() =>
            db
                .collection('events')
                .updateMany(
                    { 'organisers.username': oldName },
                    { $set: { 'organisers.$.username': newName } }
                )
        )
        .then((result) => console.log(result))
        .then(() =>
            db
                .collection('eventPlayers')
                .updateMany({ username: oldName }, { $set: { username: newName } })
        )
        .then((result) => console.log(result))
        .then(() =>
            db
                .collection('eventMatches')
                .updateMany({ 'result.winner': oldName }, { $set: { 'result.winner': newName } })
        )
        .then((result) => console.log(result))
        .then(() => client.close());
}
