const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const dayjs = require('dayjs');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();

const toDate = dayjs().subtract(3, 'months');

const gameFindSpec = { saveReplay: true };
gameFindSpec.startedAt = { $lt: toDate.toDate() };

const replayFindSpec = {};
replayFindSpec.timeStamp = { $lt: toDate.toDate() };

console.log('deleting old replays: ' + toDate.format('YYYY-MM-DD'));
const replays = db.collection('replays');
replays.deleteMany(replayFindSpec).then((result) => {
    // Updated the document with the field a equal to 2
    console.log(result);
    console.log('deleted old replays');
});

const collection = db.collection('games');
collection
    .updateMany(gameFindSpec, {
        $set: {
            saveReplay: false
        }
    })
    .then((result) => {
        console.log('updated games');
        console.log(result);
    })
    .then(() => client.close());
