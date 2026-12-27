const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
if (process.argv[3] !== '') {
    const oldName = process.argv[2];
    const newName = process.argv[3];
    const client = new MongoClient(mongoUrl);
    const db = client.db();
    // console.log('updating username: ' + oldName + ' to: ' + newName);
    // const collection = db.collection('users');
    // collection
    //     .update(
    //         { username: oldName },
    //         {
    //             $set: {
    //                 username: process.argv[3]
    //             }
    //         }
    //     )
    //     .then((result) => {
    //         // Updated the document with the field a equal to 2
    //         console.log(result);
    //     });
    // // .then(() => client.close());

    // console.log('updating game for player: ' + oldName + ' to: ' + newName);
    // const colGames = db.collection('games');
    // colGames
    //     .update(
    //         { 'players.name': oldName },
    //         { $set: { 'players.$.name': newName } },
    //         { multi: true }
    //     )
    //     .then((result) => {
    //         // Updated the document with the field a equal to 2
    //         console.log(result);
    //     });
    // // .then(() => client.close());

    console.log('updating deck username for : ' + oldName + ' to: ' + newName);
    const colGames2 = db.collection('decks');
    colGames2
        .updateMany({ username: oldName }, { $set: { username: newName } })
        .then((result) => {
            // Updated the document with the field a equal to 2
            console.log(result);
        })
        .then(() => client.close());
}
