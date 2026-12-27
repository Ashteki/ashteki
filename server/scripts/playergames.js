const { MongoClient } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('selecting games for: ' + process.argv[2]);
const collection = db.collection('games');

try {
    collection
        .find({ 'players.name': process.argv[2] })
        .toArray()
        .then((result) => {
            result.forEach((game) => {
                console.log(game);
            });
        })
        .then(() => client.close());
} catch (e) {
    console.log(e);
}
