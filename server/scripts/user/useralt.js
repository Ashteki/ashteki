const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
// console.log('args: ' + process.argv.length)
// arg index (not count)
// 2: user, 3: card id, 4..x: alt stubs
if (process.argv.length === 3) {
    const client = new MongoClient(mongoUrl);
    const db = client.db();
    const collection = db.collection('users');
    collection
        .find({ $or: [{ username: process.argv[2] }, { email: process.argv[2] }] })
        .toArray()
        .then((result) => {
            const user = result[0];
            // Updated the document with the field a equal to 2
            console.log('username: ' + process.argv[2]);
            console.log(user);
            console.log('alts: ');

            console.log(user.altArts);
        })
        .then(() => client.close());
}

if (process.argv.length > 3) {
    const client = new MongoClient(mongoUrl);
    const db = client.db();
    console.log('updating username: ' + process.argv[2] + ' alts for : ' + process.argv[3]);
    // prepare alts object
    const alts = process.argv.slice(4);
    const collection = db.collection('users');
    collection
        .updateOne(
            { username: process.argv[2] },
            {
                $set: {
                    ['altArts.' + process.argv[3]]: alts
                }
            }
        )
        .then((result) => {
            console.log(result);
        })
        .then(() => client.close());
}
