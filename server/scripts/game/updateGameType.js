const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
// console.log('args: ' + process.argv.length)
const client = new MongoClient(mongoUrl);
const db = client.db();
let args = process.argv.slice(2);

console.log('updating game type for: ' + args[0]);

const collection = db.collection('games');
collection
    .updateOne(
        {
            gameId: args[0]
        },
        {
            $set: {
                gameType: args[1] || 'casual'
            }
        }
    )
    .then((result) => {
        console.log(result);
    })
    .then(() => client.close());
