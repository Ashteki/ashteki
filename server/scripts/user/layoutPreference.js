// Counts users by game board layout settings, both in settings.optionSettings. Read only.
//   leftMode: the prompt and card log in a column on the left (left mode), or on the right
//     beside the chat (right mode).
//   fullLayout: the piles and the opponent's hand on the board (the full layout) rather than in
//     the stats bars (the compact layout, the default). It replaced compactLayout, whose saved
//     values are ignored since compact became the default.
//
// Usage: node server/scripts/user/layoutPreference.js [days] [--names]
//   days: also count only users who played a game in the last this many days (default 90)
//   --names: also list the usernames of users in right mode and of users with the full layout,
//     marking those active in that time
// Set MONGO_URL to choose the database (default: the local one).
//
// A user who never saved a value gets the default from server/settings.js (left mode, compact
// layout), so "not set" counts as the default.
const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
const args = process.argv.slice(2);
const listNames = args.includes('--names');
const days = parseInt(args.find((arg) => arg !== '--names') || '90', 10);
const client = new MongoClient(mongoUrl);
const db = client.db();
const users = db.collection('users');
const games = db.collection('games');

// Each setting's label for its default value and for the other one.
const settings = [
    { field: 'leftMode', defaultValue: true, usual: 'left mode', other: 'right mode' },
    { field: 'fullLayout', defaultValue: false, usual: 'compact layout', other: 'full layout' }
];

// Group users by a setting's value: true, false or missing.
const countBy = (field, match) =>
    users
        .aggregate([
            { $match: match },
            {
                $group: {
                    _id: { $ifNull: [`$settings.optionSettings.${field}`, 'not set'] },
                    count: { $sum: 1 }
                }
            }
        ])
        .toArray();

function report(setting, groups) {
    const counts = { true: 0, false: 0, 'not set': 0 };
    for (const group of groups) {
        counts[String(group._id)] = group.count;
    }

    const chose = counts[String(setting.defaultValue)];
    const usual = chose + counts['not set'];
    const other = counts[String(!setting.defaultValue)];
    const total = usual + other;
    const pct = (n) => (total ? ((100 * n) / total).toFixed(1) : '0.0') + '%';

    console.log(`  ${setting.usual}: ${usual} (${pct(usual)})`);
    console.log(`    chose it:    ${chose}`);
    console.log(`    the default: ${counts['not set']}`);
    console.log(`  ${setting.other}: ${other} (${pct(other)})`);
}

async function reportAll(title, match) {
    console.log(`\n${title}: ${await users.countDocuments(match)} users`);
    for (const setting of settings) {
        report(setting, await countBy(setting.field, match));
    }
}

async function main() {
    console.log('database: ' + hideCredentials(mongoUrl));

    await reportAll('All users', { disabled: { $ne: true } });

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const activeNames = await games.distinct('players.name', { startedAt: { $gt: since } });
    await reportAll(`Users who played in the last ${days} days`, {
        username: { $in: activeNames },
        disabled: { $ne: true }
    });

    if (listNames) {
        const active = new Set(activeNames);
        for (const setting of settings) {
            const offUsers = await users
                .find(
                    {
                        [`settings.optionSettings.${setting.field}`]: !setting.defaultValue,
                        disabled: { $ne: true }
                    },
                    { projection: { username: 1 }, sort: { username: 1 } }
                )
                .toArray();
            console.log(`\nUsers with ${setting.other} (* = played in the last ${days} days):`);
            for (const user of offUsers) {
                console.log(`  ${active.has(user.username) ? '*' : ' '} ${user.username}`);
            }
        }
    }
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => client.close());
