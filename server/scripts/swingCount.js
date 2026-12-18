/*
 * How games end in a top-of-round swing: the winner, going first in the final round, kills the
 * loser before the loser's first turn of it. For each such game, whether the threat model
 * (BotThreat) saw a lethal swing coming at the loser's last turn of the round before, when it
 * could still put up units or remove some; and, over every player's last turn of a round with
 * the opponent going first next, how often a predicted lethal swing came true.
 *
 *   node server/scripts/swingCount.js [options]
 *
 *   --replays data/replays  a folder of .ashteki or .replay files; default data/replays
 *   --bots                  also play each replay's two decks bot against bot, each deck going
 *                           first --repeat times, and count those games the same way
 *   --matchups <file>       also play the pairs of a matchup file (data/matchups/*.json)
 *   --repeat 1              games of each pair from each seat (default 1)
 *   --bot default           the profile both bots use
 *   --seed 1                seed Math.random for the bot games
 *   --max-minutes 10        stop starting bot games after this long
 *
 * Units are read with their printed attack, life and recover (a snapshot holds card ids and
 * tokens only), so alterations and other effects are left out of the threat.
 */
const fs = require('fs');
const path = require('path');
const BotGameRunner = require('../game/solo/BotGameRunner');
const BotMatchups = require('../game/solo/BotMatchups');
const { getProfile } = require('../game/solo/BotProfile');
const { Pseudonyms, readReplayFile, replayFiles, decks } = require('../game/solo/ReplayFile');
const { swingCount, summarise } = require('../game/solo/SwingCount');
const { loadCards } = require('../services/CardDataLoader');
const { loadPrecons } = require('../services/PreconDataLoader');

function parseArgs(argv) {
    const args = {
        replays: 'data/replays',
        bots: false,
        matchups: null,
        repeat: 1,
        bot: 'default',
        seed: 1,
        'max-minutes': 10
    };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!(key in args)) {
            throw new Error(`Unknown option ${argv[i]}`);
        }

        if (key === 'bots') {
            args.bots = true;
        } else {
            const value = argv[++i];
            args[key] = typeof args[key] === 'number' ? Number(value) : value;
        }
    }

    getProfile(args.bot);
    return args;
}

function print(name, summary) {
    const share = (n, of) => (of === 0 ? '-' : `${Math.round((100 * n) / of)}%`);
    console.log(`\n${name}: ${summary.games} games with a winner`);
    console.log(
        `  ended in a top-of-round swing: ${summary.topSwings} (${share(
            summary.topSwings,
            summary.games
        )})` + `, by final round: ${JSON.stringify(summary.byRound)}`
    );
    console.log(
        `  of those, a lethal swing foreseen at the loser's last turn before: ${summary.foreseen}` +
            ` (${share(summary.foreseen, summary.topSwings)}); predicted damage then, on average ` +
            summary.swingPredictedDamage.toFixed(1)
    );
    console.log(
        `  last turns of a round facing a predicted lethal swing (opponent first next round): ` +
            `${summary.lethalExposures}, of which the player died to it: ${summary.exposuresDied}` +
            ` (${share(summary.exposuresDied, summary.lethalExposures)})`
    );
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cards = new Map(loadCards().map((c) => [c.stub, c]));
    const pseudonyms = new Pseudonyms(path.join(args.replays, 'pseudonyms.json'));
    const replays = [];
    for (const file of replayFiles(args.replays)) {
        replays.push(await readReplayFile(file, pseudonyms));
    }

    pseudonyms.save();
    print('Players (replays)', summarise(replays.map((r) => swingCount(r.snapshots, cards))));

    const pairs = [];
    if (args.bots) {
        for (const replay of replays) {
            const byPlayer = decks(replay);
            pairs.push([byPlayer[replay.first], byPlayer[replay.second]]);
        }
    }

    if (args.matchups) {
        const precons = loadPrecons();
        const file = JSON.parse(fs.readFileSync(args.matchups, 'utf8'));
        for (const pair of file.pairs || []) {
            pairs.push(pair.map((ref) => BotMatchups.findDeck(precons, ref)));
        }
    }

    if (pairs.length === 0) {
        return;
    }

    const runner = new BotGameRunner({ cards: loadCards() });
    const results = [];
    const start = Date.now();
    let n = 0;
    let cutShort = false;
    play: for (const [a, b] of pairs) {
        for (let repeat = 0; repeat < args.repeat; repeat++) {
            for (const [deck1, deck2] of [
                [a, b],
                [b, a]
            ]) {
                if (Date.now() - start > args['max-minutes'] * 60 * 1000) {
                    cutShort = true;
                    break play;
                }

                n++;
                Math.random = BotMatchups.seededRandom(args.seed + n);
                const snapshots = [];
                runner.playGame(deck1, deck2, `swing-${n}`, {
                    firstPlayer: 'bot1',
                    profiles: { bot1: args.bot, bot2: args.bot },
                    onSnapshot: (s) => snapshots.push(s)
                });
                results.push(swingCount(snapshots, cards));
            }
        }
    }

    print(`Bots (${args.bot})${cutShort ? ', cut short' : ''}`, summarise(results));
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
