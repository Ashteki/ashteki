/*
 * Compares two bot profiles from the positions people reached: at each turn start in the
 * replays, the game is rebuilt and played to its end twice with the same seed, the player whose
 * turn begins (the seat) played by --bot in one game and by --versus in the other, the opponent
 * by --versus in both. The seat's wins under each profile are compared, as a pair per position:
 * the two games play out the same until the profiles choose differently, so only the positions
 * where the results differ count for one profile or the other. See
 * server/game/solo/ReplayPlayout.js.
 *
 * Unlike the bot-against-bot benchmark (botGames.js), the positions are the players' boards,
 * such as a board lead against a low phoenixborn, rather than those bots reach against each
 * other. The opponent is still a bot.
 *
 *   node server/scripts/replayPlayouts.js --bot pbFlat --versus default
 *
 *   --replays data/replays  a folder of .ashteki or .replay files; default data/replays
 *   --bot default           the profile tried in the seat (server/game/solo/BotProfile.js)
 *   --versus default        the profile it is compared with, which also plays the opponent
 *   --repeat 1              play each position this many times (seeds), each as a pair
 *   --seed 1                the first seed; each play of a position has its own
 *   --player P13            only the positions of this player
 *   --max-minutes 10        stop starting positions after this long and print what was played,
 *                           marked as cut short; positions are played in a seeded random order,
 *                           so a run cut short is a sample of them all
 *
 * 1578 positions take about 11 minutes a play (two games each). Player names are never printed.
 */
const path = require('path');
const { Pseudonyms, readReplayFile, replayFiles } = require('../game/solo/ReplayFile');
const { turnStarts, playerStep } = require('../game/solo/ReplayAgreement');
const { ReplayPlayout } = require('../game/solo/ReplayPlayout');
const { seededRandom } = require('../game/solo/BotMatchups');
const { getProfile } = require('../game/solo/BotProfile');
const { loadCards } = require('../services/CardDataLoader');

function parseArgs(argv) {
    const args = {
        replays: 'data/replays',
        bot: 'default',
        versus: 'default',
        repeat: 1,
        seed: 1,
        player: null,
        'max-minutes': 10
    };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!(key in args)) {
            throw new Error(`Unknown option ${argv[i]}`);
        }

        const value = argv[++i];
        args[key] = typeof args[key] === 'number' ? Number(value) : value;
    }

    getProfile(args.bot);
    getProfile(args.versus);
    return args;
}

const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : '-');

/**
 * The pairs of games for a group of positions.
 */
class Tally {
    constructor() {
        this.pairs = 0;
        this.botWins = 0;
        this.versusWins = 0;
        // the bot's game won and the other lost, and the other way round
        this.gains = 0;
        this.losses = 0;
    }

    add(bot, versus) {
        this.pairs++;
        this.botWins += bot.seatWon ? 1 : 0;
        this.versusWins += versus.seatWon ? 1 : 0;
        this.gains += bot.seatWon && !versus.seatWon ? 1 : 0;
        this.losses += !bot.seatWon && versus.seatWon ? 1 : 0;
    }

    // how many standard errors the gains are from the losses (a sign test): 2 or more is
    // unlikely to be chance
    get z() {
        const differ = this.gains + this.losses;
        return differ ? (this.gains - this.losses) / Math.sqrt(differ) : 0;
    }

    cells() {
        return [
            String(this.pairs),
            percent(this.botWins, this.pairs),
            percent(this.versusWins, this.pairs),
            String(this.gains),
            String(this.losses),
            this.z.toFixed(1)
        ];
    }
}

function group(map, key) {
    if (!map.has(key)) {
        map.set(key, new Tally());
    }

    return map.get(key);
}

function printTable(title, rows, args, label = 28) {
    const header = ['Pairs', args.bot, args.versus, 'Gains', 'Losses', 'z'];
    console.log(`\n${title}`);
    console.log(''.padEnd(label) + header.map((h) => h.padStart(12)).join(''));
    for (const [name, tally] of rows) {
        console.log(
            String(name).padEnd(label) +
                tally
                    .cells()
                    .map((c) => c.padStart(12))
                    .join('')
        );
    }
}

// the seat's board lead (attack and life left of its units, less the opponent's), bucketed
function boardBucket(lead) {
    if (lead <= -5) {
        return '1 behind by 5 or more';
    } else if (lead < 0) {
        return '2 behind by 1 to 4';
    } else if (lead === 0) {
        return '3 even';
    } else if (lead < 5) {
        return '4 ahead by 1 to 4';
    }

    return '5 ahead by 5 or more';
}

function shuffle(items, random) {
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }

    return items;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cards = loadCards();
    const all = Array.isArray(cards) ? cards : Object.values(cards);
    const playout = new ReplayPlayout({ cards: all });
    const pseudonyms = new Pseudonyms(path.join(args.replays, 'pseudonyms.json'));

    const positions = [];
    for (const file of replayFiles(args.replays)) {
        const replay = await readReplayFile(file, pseudonyms);
        for (const position of turnStarts(replay)) {
            if (args.player && position.player !== args.player) {
                continue;
            }

            const step = playerStep(replay, position.index, position.player);
            positions.push({ replay, position, step: step ? step.kind : 'not shown' });
        }
    }

    pseudonyms.save();
    shuffle(positions, seededRandom(args.seed));

    const overall = new Tally();
    const byStep = new Map();
    const byBoard = new Map();
    const byRound = new Map();
    const outcomes = {};
    const errors = {};
    let approximate = 0;
    let skipped = 0;
    let cutShort = false;
    const started = Date.now();
    let lastProgress = started;
    let play = 0;

    for (const { replay, position, step } of positions) {
        if (Date.now() - started > args['max-minutes'] * 60000) {
            cutShort = true;
            break;
        }

        if (Date.now() - lastProgress > 60000) {
            lastProgress = Date.now();
            console.error(
                `${overall.pairs} pairs played in ${((lastProgress - started) / 60000).toFixed(
                    1
                )} min`
            );
        }

        const snapshot = replay.snapshots[position.index];
        for (let r = 0; r < args.repeat; r++) {
            const seed = args.seed + play++;
            let bot;
            let versus;
            try {
                Math.random = seededRandom(seed);
                bot = playout.play(replay, snapshot, { seat: args.bot, opponent: args.versus });
                Math.random = seededRandom(seed);
                versus = playout.play(replay, snapshot, {
                    seat: args.versus,
                    opponent: args.versus
                });
            } catch (error) {
                // the position could not be rebuilt
                skipped++;
                const key = String(error.stack || error)
                    .split('\n')
                    .slice(0, 2)
                    .join(' ');
                errors[key] = (errors[key] || 0) + 1;
                break;
            }

            for (const result of [bot, versus]) {
                outcomes[result.outcome] = (outcomes[result.outcome] || 0) + 1;
                for (const error of result.errors) {
                    const key = error.split('\n').slice(0, 2).join(' ');
                    errors[key] = (errors[key] || 0) + 1;
                }
            }

            approximate += r === 0 && bot.approximate ? 1 : 0;
            overall.add(bot, versus);
            group(byStep, step).add(bot, versus);
            group(byBoard, boardBucket(bot.lead.board)).add(bot, versus);
            group(byRound, position.round >= 4 ? '4+' : String(position.round)).add(bot, versus);
        }
    }

    if (cutShort) {
        console.log(
            `CUT SHORT: the ${args['max-minutes']}-minute limit (--max-minutes) was reached ` +
                `after ${overall.pairs} of ${positions.length * args.repeat} pairs`
        );
    }

    console.log(
        `${args.bot} against ${args.versus} in the seat to move, from ${overall.pairs} plays of ` +
            `the replays' turn starts (${args.repeat} a position); the opponent is ` +
            `${args.versus}. ${skipped} positions could not be rebuilt; ${approximate} were ` +
            `rebuilt approximately.`
    );
    console.log(
        `Outcomes of the ${overall.pairs * 2} games: ` +
            Object.entries(outcomes)
                .map(([outcome, n]) => `${outcome} ${n}`)
                .join(', ')
    );
    console.log(
        "The seat's wins with each profile. Gains: positions where it won with " +
            `${args.bot} and lost with ${args.versus}; Losses: the other way round. z: (gains - ` +
            'losses) / sqrt(gains + losses); beyond 2 either way is unlikely to be chance.'
    );
    printTable('Overall', [['All', overall]], args);
    printTable(
        "By the player's step at the position",
        [...byStep.entries()].sort((a, b) => b[1].pairs - a[1].pairs),
        args
    );
    printTable(
        "By the seat's board lead (attack and life left of its units, less the opponent's)",
        [...byBoard.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([name, tally]) => [name.slice(2), tally]),
        args
    );
    printTable(
        'By round',
        [...byRound.entries()].sort((a, b) => a[0].localeCompare(b[0])),
        args
    );

    if (Object.keys(errors).length > 0) {
        console.log('\nErrors:');
        for (const [error, count] of Object.entries(errors)) {
            console.log(`  ${count} x ${error}`);
        }
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
