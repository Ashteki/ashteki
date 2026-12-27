const { MongoClient, ObjectId } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('deleting game: ' + process.argv[2]);
const collection = db.collection('games');
collection
    .deleteOne({ _id: new ObjectId(process.argv[2]) })
    .then((result) => {
        // Updated the document with the field a equal to 2
        console.log(result);
    })
    .then(() => client.close());
