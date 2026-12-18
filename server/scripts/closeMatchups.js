/**
 * Writes a matchup file of the close matchups in a botGames.js run: the pairs of decks whose
 * winner depends on play, so a benchmark spends its games where two profiles can differ.
 *
 *   node server/scripts/botGames.js --round-robin --group aparty --repeat 3 --seed 1001 \
 *       --quiet --summary aparty-selection.json
 *   node server/scripts/closeMatchups.js --summary aparty-selection.json \
 *       --out data/matchups/aparty-close.json --repeat 5
 *
 * Select from a default-against-default run on a seed the tests will not use (the benchmarks
 * use --seed 1), so the pairs are not those that looked close by luck in the games measured.
 *
 *   --summary <file>   a summary written by botGames.js --summary
 *   --out <file>       the matchup file to write: { pairs, repeat, selection }
 *   --min 0.2          the least share of a pair's games its first-named deck may win
 *   --max 0.8          the most
 *   --repeat 5         the file's repeat: games a pair from each seat (botGames.js --repeat
 *                      overrides it)
 */
const fs = require('fs');
const path = require('path');
const BotMatchups = require('../game/solo/BotMatchups');

function parseArgs(argv) {
    const args = { min: 0.2, max: 0.8, repeat: 5 };
    for (let i = 0; i < argv.length; i++) {
        const name = argv[i].replace(/^--/, '');
        const value = argv[++i];
        args[name] = ['min', 'max', 'repeat'].includes(name) ? Number(value) : value;
    }

    if (!args.summary || !args.out) {
        throw new Error('Give --summary <botGames.js summary> and --out <matchup file>');
    }

    return args;
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    const summary = JSON.parse(fs.readFileSync(args.summary, 'utf8'));
    const pairs = BotMatchups.closePairs(summary.matchups, args.min, args.max);
    const all = Object.keys(summary.matchups).length;
    const source = summary.args || {};
    const file = {
        pairs,
        repeat: args.repeat,
        selection: {
            date: new Date().toISOString().slice(0, 10),
            group: source.group,
            seed: source.seed,
            games: summary.games,
            range: [args.min, args.max],
            pairs: `${pairs.length} of ${all}`
        }
    };

    fs.mkdirSync(path.dirname(args.out), { recursive: true });
    fs.writeFileSync(args.out, JSON.stringify(file, null, 4) + '\n');
    console.log(`${pairs.length} of ${all} matchups are close; written to ${args.out}`);
}

main();
