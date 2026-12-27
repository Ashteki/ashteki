const { MongoClient, ObjectId } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('selecting deck: ' + process.argv[2]);
const collection = db.collection('decks');
collection
    .find({ _id: new ObjectId(process.argv[2]) })
    .toArray()
    .then((result) => {
        result.forEach((deck) => {
            console.log(deck);
        });
    })
    .then(() => client.close());
