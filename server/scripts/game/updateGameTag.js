const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
// console.log('args: ' + process.argv.length)
const client = new MongoClient(mongoUrl);
const db = client.db();
let args = process.argv.slice(2);
if (!args[1]) {
    process.exit();
}

console.log('updating game tag for: ' + args[0]);

const collection = db.collection('games');
collection
    .updateOne(
        {
            gameId: args[0]
        },
        {
            $set: {
                label: args[1]
            }
        }
    )
    .then((result) => {
        console.log(result);
    })
    .then(() => client.close());
