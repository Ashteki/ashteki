/*
 * Compares how games go when people play them and when the bot does: dice spent, cards played,
 * spellboard and die power uses, meditations, attacks and the board, round by round, averaged
 * over the players still playing each round. Then what a turn exchanges (GamePace
 * turnExchanges), from each turn start to the next: the change in the turn player's lead in ready
 * dice and on the battlefield (units valued by the dice it takes to put them into play), the board
 * gained per die given up, the bad exchanges (dice lead lost, board lead not gained) and the
 * free gains (a lead gained, neither lost), for all players and for the games' winners.
 *
 *   node server/scripts/gamePace.js [options]
 *
 *   --replays data/replays  a folder of .ashteki or .replay files (as the Matches page exports
 *                           them); default data/replays
 *   --bots                  also play each replay's two decks bot against bot, with each deck
 *                           going first, and show the bots' figures beside the players'
 *   --repeat 1              with --bots, how many times each deck goes first (default 1)
 *   --bot default           with --bots, the profile both bots use (server/game/solo/BotProfile.js)
 *   --seed 1                seed Math.random for the bot games (default 1)
 *   --rounds 5              show rounds 1 to this (default 5)
 *   --max-minutes 10        stop starting bot games after this long (default 10)
 *
 * Player names are never printed: players get pseudonyms (P01, ...), kept the same across runs
 * in pseudonyms.json in the replay folder (see ReplayFile.js).
 */
Error.stackTraceLimit = 40;

const BotGameRunner = require('../game/solo/BotGameRunner');
const BotMatchups = require('../game/solo/BotMatchups');
const { getProfile } = require('../game/solo/BotProfile');
const path = require('path');
const {
    Pseudonyms,
    readReplayFile,
    replayFiles,
    decks,
    winner
} = require('../game/solo/ReplayFile');
const {
    gamePace,
    averagePace,
    battlefieldValues,
    turnExchanges,
    exchangeSummary
} = require('../game/solo/GamePace');
const { loadCards } = require('../services/CardDataLoader');

function parseArgs(argv) {
    const args = {
        replays: 'data/replays',
        bots: false,
        repeat: 1,
        bot: 'default',
        seed: 1,
        rounds: 5,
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

const Figures = [
    ['diceSpent', 'Dice spent'],
    ['meditations', 'Meditations'],
    ['played.Ready Spell', 'Ready spells played'],
    ['played.Ally', 'Allies played'],
    ['played.Conjuration', 'Conjurations played'],
    ['played.Action Spell', 'Action spells played'],
    ['played.Alteration Spell', 'Alterations played'],
    ['played.Reaction Spell', 'Reaction spells played'],
    ['spellUses', 'Ready spell abilities used'],
    ['diePowers', 'Die powers used'],
    ['attacks', 'Attacks'],
    ['pbAttacks', 'Phoenixborn attacks'],
    ['attackers', 'Attacking units'],
    ['units', 'Units at round end'],
    ['spells', 'Spellboard at round end'],
    ['pbDamage', 'Damage on own phoenixborn']
];

function figure(row, key) {
    if (!row) {
        return null;
    }

    const [first, second] = key.split('.');
    const value = second ? row[first][second] || 0 : row[first];
    return value;
}

function printTable(columns, rounds) {
    const label = 30;
    const width = 7 * columns.length + 2;
    const header = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}`.padEnd(width));
    console.log('\n' + ''.padEnd(label) + header.join(''));
    console.log(
        ''.padEnd(label) +
            Array.from({ length: rounds }, () =>
                columns
                    .map((c) => c.name.padStart(7))
                    .join('')
                    .padEnd(width)
            ).join('')
    );
    const samples = (r) => columns.map((c) => String(c.average[r] ? c.average[r].samples : 0));
    console.log(
        'Players still playing'.padEnd(label) +
            Array.from({ length: rounds }, (_, r) =>
                samples(r)
                    .map((s) => s.padStart(7))
                    .join('')
                    .padEnd(width)
            ).join('')
    );
    for (const [key, name] of Figures) {
        const cells = Array.from({ length: rounds }, (_, r) =>
            columns
                .map((c) => {
                    const value = figure(c.average[r], key);
                    return (value === null ? '-' : value.toFixed(1)).padStart(7);
                })
                .join('')
                .padEnd(width)
        );
        console.log(name.padEnd(label) + cells.join(''));
    }
}

function printLengths(name, results) {
    const rounds = results.map((r) => r.rounds);
    const byLength = new Map();
    for (const n of rounds) {
        byLength.set(n, (byLength.get(n) || 0) + 1);
    }

    const mean = rounds.reduce((a, b) => a + b, 0) / Math.max(1, rounds.length);
    const firstWins = results.filter((r) => r.winner === 'first').length;
    console.log(
        `${name}: ${results.length} games, ${mean.toFixed(1)} rounds on average (` +
            [...byLength.entries()]
                .sort((a, b) => a[0] - b[0])
                .map(([n, c]) => `${c} x ${n}`)
                .join(', ') +
            `), first player won ${firstWins}`
    );
}

function printExchanges(columns) {
    const label = 40;
    const summaries = columns.map((c) => ({
        all: exchangeSummary(c.turns),
        winners: exchangeSummary(c.turns.filter((t) => t.won))
    }));
    const percent = (x) => `${(100 * x).toFixed(0)}%`;
    const rows = [
        ['Turns', (s) => String(s.all.turns)],
        ['Dice lead change', (s) => s.all.diceDiff.toFixed(2)],
        ['Board lead change', (s) => s.all.boardDiff.toFixed(2)],
        ['Board per die', (s) => (s.all.boardPerDie === null ? '-' : s.all.boardPerDie.toFixed(2))],
        ['Bad exchanges (dice lost, no board)', (s) => percent(s.all.badExchange)],
        ['Free gains (gained, nothing lost)', (s) => percent(s.all.freeGain)],
        ['Free gains, winners', (s) => percent(s.winners.freeGain)]
    ];
    console.log('\nWhat a turn exchanges (per turn, for the player whose turn it is)');
    console.log(''.padEnd(label) + columns.map((c) => c.name.padStart(10)).join(''));
    for (const [name, value] of rows) {
        console.log(name.padEnd(label) + summaries.map((s) => value(s).padStart(10)).join(''));
    }
}

// turnExchanges rows, each marked won when its player won the game
function exchanges(snapshots, values, winnerName) {
    return turnExchanges(snapshots, values).map((t) => ({ ...t, won: t.player === winnerName }));
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cards = loadCards();
    const values = battlefieldValues(cards);
    const files = replayFiles(args.replays);
    if (files.length === 0) {
        throw new Error(`No .ashteki or .replay files in ${args.replays}`);
    }

    const pseudonyms = new Pseudonyms(path.join(args.replays, 'pseudonyms.json'));
    const replays = [];
    for (const file of files) {
        const replay = await readReplayFile(file, pseudonyms);
        const pace = gamePace(replay.snapshots);
        const byPlayer = decks(replay);
        const won = winner(replay);
        replays.push({
            decks: { first: byPlayer[replay.first], second: byPlayer[replay.second] },
            pace,
            turns: exchanges(replay.snapshots, values, won),
            result: {
                rounds: pace.rounds,
                winner: won && (won === replay.first ? 'first' : 'second')
            }
        });
    }

    pseudonyms.save();

    const columns = [
        {
            name: 'Players',
            average: averagePace(replays.map((r) => r.pace)),
            turns: replays.flatMap((r) => r.turns)
        }
    ];
    printLengths(
        'Players',
        replays.map((r) => r.result)
    );

    if (args.bots) {
        const runner = new BotGameRunner({ cards });
        const paces = [];
        const turns = [];
        const results = [];
        const errors = new Map();
        const start = Date.now();
        const planned = replays.length * 2 * args.repeat;
        let n = 0;
        let cutShort = false;
        let lastProgress = start;
        play: for (const replay of replays) {
            for (let repeat = 0; repeat < args.repeat; repeat++) {
                // each deck goes first once a repeat
                for (const [deck1, deck2] of [
                    [replay.decks.first, replay.decks.second],
                    [replay.decks.second, replay.decks.first]
                ]) {
                    if (Date.now() - start > args['max-minutes'] * 60 * 1000) {
                        cutShort = true;
                        break play;
                    }

                    if (Date.now() - lastProgress >= 60 * 1000) {
                        lastProgress = Date.now();
                        process.stderr.write(`${n}/${planned} bot games played\n`);
                    }

                    n++;
                    Math.random = BotMatchups.seededRandom(args.seed + n);
                    const snapshots = [];
                    const result = runner.playGame(deck1, deck2, `pace-${n}`, {
                        firstPlayer: 'bot1',
                        profiles: { bot1: args.bot, bot2: args.bot },
                        onSnapshot: (s) => snapshots.push(s)
                    });
                    for (const error of result.errors) {
                        const line = error.split('\n')[0];
                        errors.set(line, (errors.get(line) || 0) + 1);
                    }

                    paces.push(gamePace(snapshots));
                    turns.push(...exchanges(snapshots, values, result.winner));
                    results.push({
                        rounds: result.rounds,
                        winner: result.winner === 'bot1' ? 'first' : result.winner && 'second'
                    });
                }
            }
        }

        if (cutShort) {
            console.log(
                `CUT SHORT: the ${args['max-minutes']}-minute limit (--max-minutes) was ` +
                    `reached after ${n} of ${planned} bot games`
            );
        }

        printLengths(`Bots (${args.bot})`, results);
        if (errors.size > 0) {
            console.log('Bot game errors:');
            errors.forEach((count, line) => console.log(`  ${count} x ${line}`));
        }

        columns.push({ name: 'Bots', average: averagePace(paces), turns });
    }

    printTable(columns, args.rounds);
    printExchanges(columns);
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
