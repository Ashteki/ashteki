const { MongoClient } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('updating conji count for errata: ' + process.argv[2] + ' count: ' + process.argv[3]);
const collection = db.collection('decks');
collection
    .updateMany(
        { 'conjurations.id': process.argv[2] },
        { $set: { 'conjurations.$.count': process.argv[3] } }
    )
    .then((result) => {
        // Updated the document with the field a equal to 2
        console.log(result);
    })
    .then(() => client.close());
