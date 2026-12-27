const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('selecting user: ' + process.argv[2]);
const collection = db.collection('users');
collection
    .find({ $or: [{ username: process.argv[2] }, { email: process.argv[2] }] })
    .toArray()
    .then((result) => {
        console.log(result);
    })
    .then(() => client.close());
