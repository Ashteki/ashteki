const { MongoClient, ObjectId } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('redacting game: ' + process.argv[2] + ' User: ' + process.argv[3]);
const collection = db.collection('games');
collection
    .updateOne(
        { _id: new ObjectId(process.argv[2]), 'players.name': process.argv[3] },
        { $set: { 'players.$.name': process.argv[3] + '*' } }
    )
    .then((result) => {
        // Updated the document with the field a equal to 2
        console.log(result);
    })
    // the decks kept on a league game
    .then(() =>
        collection.updateOne(
            { _id: new ObjectId(process.argv[2]), 'decks.player': process.argv[3] },
            { $set: { 'decks.$.player': process.argv[3] + '*' } }
        )
    )
    .then(() => client.close());
