// Counts users by game board layout: left mode (the prompt and card log in a column on the left)
// or right mode (the prompt on the right, beside the chat). Read only.
//
// Usage: node server/scripts/user/layoutPreference.js [days]
//   days: also count only users who played a game in the last this many days (default 90)
// Set MONGO_URL to choose the database (default: the local one).
//
// leftMode is in settings.optionSettings. A user who never changed it gets the default from
// server/settings.js (left mode), so "not set" counts as left.
const monk = require('monk');

const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
const days = parseInt(process.argv[2] || '90', 10);
const db = monk(mongoUrl);
const users = db.get('users');
const games = db.get('games');

// Group users by their leftMode value: true, false or missing.
const countByLeftMode = (match) =>
    users.aggregate([
        { $match: match },
        {
            $group: {
                _id: { $ifNull: ['$settings.optionSettings.leftMode', 'not set'] },
                count: { $sum: 1 }
            }
        }
    ]);

function report(title, groups) {
    const counts = { true: 0, false: 0, 'not set': 0 };
    for (const group of groups) {
        counts[String(group._id)] = group.count;
    }

    const left = counts.true + counts['not set'];
    const right = counts.false;
    const total = left + right;
    const pct = (n) => (total ? ((100 * n) / total).toFixed(1) : '0.0') + '%';

    console.log(`\n${title}: ${total} users`);
    console.log(`  left mode:  ${left} (${pct(left)})`);
    console.log(`    chose it:    ${counts.true}`);
    console.log(`    the default: ${counts['not set']}`);
    console.log(`  right mode: ${right} (${pct(right)})`);
}

async function main() {
    console.log('database: ' + mongoUrl.replace(/\/\/[^@/]*@/, '//<credentials>@'));

    report('All users', await countByLeftMode({ disabled: { $ne: true } }));

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const activeNames = await games.distinct('players.name', { startedAt: { $gt: since } });
    report(
        `Users who played in the last ${days} days`,
        await countByLeftMode({ username: { $in: activeNames }, disabled: { $ne: true } })
    );
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => db.close());
