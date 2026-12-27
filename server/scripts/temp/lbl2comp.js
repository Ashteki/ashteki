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
    .updateMany(
        {
            gameType: 'casual',
            label: {
                $in: [
                    'Ashcon',
                    'ashcon2',
                    'ashcon pod l',
                    'Ashcon2 Pod L',
                    'AshCon podQ',
                    'Ashcon 2',
                    'SBB',
                    'SB8',
                    'SB 8',
                    'SPQ1',
                    'SQP1',
                    'Ashcon pod A for Crescentus',
                    'PQLC'
                ]
            }
        },
        {
            $set: {
                gameType: 'competitive'
            }
        }
    )
    .then((result) => {
        console.log(result);
    })
    .then(() => client.close());
