const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
// 2: user, 3: card id, 4..x: alt stubs
if (process.argv.length > 3) {
    const client = new MongoClient(mongoUrl);
    const db = client.db();
    console.log('updating username: ' + process.argv[2] + ' alts for : ' + process.argv[3]);
    // prepare alts object
    const newAlt = process.argv[4]; // will include multiples
    console.log(newAlt);

    const collection = db.collection('users');
    collection
        .updateOne(
            { username: process.argv[2] },
            {
                $push: {
                    ['altArts.' + process.argv[3]]: newAlt
                }
            }
        )
        .then((result) => {
            console.log(result);
        })
        .then(() => client.close());
}
