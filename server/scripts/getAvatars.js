/*eslint no-console:0 */
const { MongoClient } = require('mongodb');
const hideCredentials = require('./hideCredentials.js');
const _ = require('underscore');
const fs = require('fs');
const crypto = require('crypto');
const { httpRequest } = require('../util.js');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
console.log('attached to: ' + hideCredentials(mongoUrl));
const client = new MongoClient(mongoUrl);
const db = client.db();

function writeFile(path, data, opts = 'utf8') {
    return new Promise((resolve, reject) => {
        fs.writeFile(path, data, opts, (err) => {
            if (err) {
                return reject(err);
            }

            resolve();
        });
    });
}

const getProfilePics = async () => {
    let dbUsers = db.collection('users');

    let count = await dbUsers.estimatedDocumentCount();

    console.info(count, 'users to process');
    let numberProcessed = 0;
    let chunkSize = 5000;
    while (numberProcessed < count) {
        let users = await dbUsers
            .find({ enableGravatar: { $ne: true } }, { limit: chunkSize, skip: numberProcessed })
            .toArray();
        console.info('loaded', _.size(users), 'users');
        for (let user of users) {
            let randomHash = crypto.randomBytes(32).toString('hex');
            let avatar = await httpRequest(
                `https://www.gravatar.com/avatar/${randomHash}?d=identicon&s=24`,
                { encoding: null }
            );
            await writeFile(`public/img/avatar/${user.username}.png`, avatar, 'binary');
        }

        numberProcessed += _.size(users);
        console.info('processed', numberProcessed, 'users');
    }

    client.close();
};

getProfilePics();
