// Counts users by game board layout settings, both in settings.optionSettings. Read only.
//   leftMode: the prompt and card log in a column on the left (left mode), or on the right
//     beside the chat (right mode).
//   compactLayout: the piles and the opponent's hand in the stats bars rather than on the board.
//
// Usage: node server/scripts/user/layoutPreference.js [days] [--names]
//   days: also count only users who played a game in the last this many days (default 90)
//   --names: also list the usernames of users in right mode and of users with compact layout
//     off, marking those active in that time
// Set MONGO_URL to choose the database (default: the local one).
//
// A user who never saved a value gets the default from server/settings.js (left mode, compact
// layout on), so "not set" counts as the default.
const monk = require('monk');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
const args = process.argv.slice(2);
const listNames = args.includes('--names');
const days = parseInt(args.find((arg) => arg !== '--names') || '90', 10);
const db = monk(mongoUrl);
const users = db.get('users');
const games = db.get('games');

const settings = [
    { field: 'leftMode', on: 'left mode', off: 'right mode' },
    { field: 'compactLayout', on: 'compact layout on', off: 'compact layout off' }
];

// Group users by a setting's value: true, false or missing.
const countBy = (field, match) =>
    users.aggregate([
        { $match: match },
        {
            $group: {
                _id: { $ifNull: [`$settings.optionSettings.${field}`, 'not set'] },
                count: { $sum: 1 }
            }
        }
    ]);

function report(setting, groups) {
    const counts = { true: 0, false: 0, 'not set': 0 };
    for (const group of groups) {
        counts[String(group._id)] = group.count;
    }

    const on = counts.true + counts['not set'];
    const off = counts.false;
    const total = on + off;
    const pct = (n) => (total ? ((100 * n) / total).toFixed(1) : '0.0') + '%';

    console.log(`  ${setting.on}: ${on} (${pct(on)})`);
    console.log(`    chose it:    ${counts.true}`);
    console.log(`    the default: ${counts['not set']}`);
    console.log(`  ${setting.off}: ${off} (${pct(off)})`);
}

async function reportAll(title, match) {
    console.log(`\n${title}: ${await users.count(match)} users`);
    for (const setting of settings) {
        report(setting, await countBy(setting.field, match));
    }
}

async function main() {
    console.log('database: ' + mongoUrl.replace(/\/\/[^@/]*@/, '//<credentials>@'));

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
            const offUsers = await users.find(
                { [`settings.optionSettings.${setting.field}`]: false, disabled: { $ne: true } },
                { projection: { username: 1 }, sort: { username: 1 } }
            );
            console.log(`\nUsers with ${setting.off} (* = played in the last ${days} days):`);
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
    .finally(() => db.close());
