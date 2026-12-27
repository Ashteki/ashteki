const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();
console.log('updating user: ' + process.argv[2]);
const collection = db.collection('users');
collection
    .updateOne(
        { username: process.argv[2] },
        {
            $set: {
                permissions: { isAdmin: true, canManagePermissions: true, canManageUsers: true }
            }
        }
    )
    .then((result) => {
        // Updated the document with the field a equal to 2
        console.log(result);
    })
    .then(() => client.close());
