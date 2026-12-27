const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
// console.log('args: ' + process.argv.length)

const client = new MongoClient(mongoUrl);

const db = client.db();
console.log('updating game type beginner to casual');
const collection = db.collection('games');
collection
    .find({
        gameType: 'casual',
        label: { $exists: true, $nin: ['', null] }
    })
    .toArray()
    .then((result) => {
        console.log(result);
    })
    .then(() => client.close());
