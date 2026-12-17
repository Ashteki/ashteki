/*
 * Plays bot-vs-bot games between precon decks and prints a summary: how games ended, wins by
 * deck and matchup, stalls (prompts a bot could not answer) and errors.
 *
 *   node server/scripts/botGames.js [options]
 *
 * Which games (one of these; random is the default):
 *   --games 20            that many games between random decks of --group (mirror matches too)
 *   --round-robin         every pair of decks in --group
 *   --matchups <file>     the pairs in a matchup file:
 *                         { "decks": [names or precon_ids] } for every pair of those decks, or
 *                         { "pairs": [[deck, deck], ...] }, and optionally "repeat"
 * With --round-robin or --matchups each pair is played --repeat times (default 1, or the file's
 * "repeat") with each deck going first, so 2 x repeat games a pair.
 *
 * Which bots (profiles from server/game/solo/BotProfile.js):
 *   --bot1 default        the profile of the bot playing deck1 (default: default)
 *   --bot2 default        the profile of the bot playing deck2
 * When the two differ, every game is played twice with the same seed, swapping the profiles,
 * so each profile plays each deck from each seat; the summary then adds wins by profile, overall
 * and in close matchups (those whose decks won between 30% and 70% of their games in this run:
 * a lopsided matchup goes to the stronger deck whichever bot plays it, so says little).
 *   node server/scripts/botGames.js --round-robin --group aparty --seed 1 --quiet \
 *       --bot1 baseline --bot2 default
 * That is the full benchmark (the Adventuring Party decks, built to play each other: 300 pairs,
 * 1200 games with two profiles, about 5 minutes). For a short test first, add --decks 6
 * --repeat 5 (the first Adventuring Party set: 300 games, about a minute). --group ascendancy
 * --repeat 10 (600 games, about 4 minutes) is the second benchmark. The early precons (reborn) are not used: many
 * are not effective decks as they are.
 *
 * Other options:
 *   --group aparty        a precon group name from PreconDataLoader (aparty, ascendancy, dualduel,
 *                         ...; default aparty)
 *   --decks 6             only the first that many decks of --group, in file order
 *   --rounds 30           a game still going after this many rounds is a draw (round-limit)
 *   --seed <n>            seed Math.random, so the same command plays the same games (each game
 *                         is seeded with <n> + its number, so it does not depend on earlier games)
 *   --log <dir>           write each game's result and chat to <dir>/game-<n>.json
 *   --summary <file>      write the summary as JSON, to compare runs
 *   --quiet               no line per game
 *   --max-minutes 10      stop starting games after this long (default 10) and print the summary
 *                         of those played, marked as cut short; with two profiles, a game's
 *                         second order is still played, so both profiles play the same games
 * Every minute a progress line (games played of planned) goes to stderr, even with --quiet.
 */
// card errors are often deep in the engine's step pipeline
Error.stackTraceLimit = 40;

const fs = require('fs');
const path = require('path');

const BotGameRunner = require('../game/solo/BotGameRunner');
const BotMatchups = require('../game/solo/BotMatchups');
const { getProfile } = require('../game/solo/BotProfile');
const { loadCards } = require('../services/CardDataLoader');
const { loadPrecons } = require('../services/PreconDataLoader');

const Flags = ['round-robin', 'quiet'];

function parseArgs(argv) {
    const args = {
        games: 20,
        group: 'aparty',
        decks: null,
        rounds: 30,
        repeat: null,
        seed: null,
        matchups: null,
        log: null,
        summary: null,
        bot1: 'default',
        bot2: 'default',
        'max-minutes': 10,
        'round-robin': false,
        quiet: false
    };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!(key in args)) {
            throw new Error(`Unknown option ${argv[i]}`);
        }

        if (Flags.includes(key)) {
            args[key] = true;
        } else {
            const value = argv[++i];
            args[key] = ['games', 'rounds', 'repeat', 'seed', 'max-minutes', 'decks'].includes(key)
                ? Number(value)
                : value;
        }
    }

    getProfile(args.bot1);
    getProfile(args.bot2);
    return args;
}

function countBy(items) {
    const counts = new Map();
    for (const item of items) {
        counts.set(item, (counts.get(item) || 0) + 1);
    }

    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function percent(won, played) {
    return played > 0 ? `${Math.round((100 * won) / played)}%` : '-';
}

/**
 * The games to play, as { deck1, deck2, firstPlayer } (firstPlayer undefined means random).
 */
function planGames(args) {
    const precons = loadPrecons().filter((d) => !d.mode);
    const group = precons
        .filter((d) => d.groupName === args.group)
        .slice(0, args.decks || undefined);

    if (args.matchups) {
        const file = JSON.parse(fs.readFileSync(args.matchups, 'utf8'));
        const pairs = file.pairs
            ? file.pairs.map((pair) => pair.map((ref) => BotMatchups.findDeck(precons, ref)))
            : BotMatchups.roundRobin(file.decks.map((ref) => BotMatchups.findDeck(precons, ref)));
        return BotMatchups.schedule(pairs, args.repeat || file.repeat || 1);
    }

    if (group.length < 2) {
        throw new Error(`Precon group ${args.group} has fewer than 2 player decks`);
    }

    if (args['round-robin']) {
        return BotMatchups.schedule(BotMatchups.roundRobin(group), args.repeat || 1);
    }

    const pick = () => group[Math.floor(Math.random() * group.length)];
    return Array.from({ length: args.games }, () => ({ deck1: pick(), deck2: pick() }));
}

function printSummary(results) {
    const won = results.filter((r) => r.outcome === 'won');
    console.log('\nOutcomes:');
    for (const [outcome, count] of countBy(results.map((r) => r.outcome))) {
        console.log(`  ${outcome}: ${count}`);
    }

    if (won.length > 0) {
        const rounds = won.reduce((sum, r) => sum + r.rounds, 0) / won.length;
        const firstPlayerWins = won.filter((r) => r.winner === r.firstPlayer).length;
        console.log(`Average rounds in finished games: ${rounds.toFixed(1)}`);
        console.log(`First player won ${firstPlayerWins} of ${won.length} finished games`);
    }

    const { decks, matchups } = BotMatchups.summarise(results);
    const matchupKey = (r) => [r.decks.bot1, r.decks.bot2].sort().join(' vs ');
    const isClose = (r) => {
        const t = matchups.get(matchupKey(r));
        return t.won >= 0.3 * t.played && t.won <= 0.7 * t.played;
    };

    const profiles = new Map();
    for (const result of results) {
        for (const seat of ['bot1', 'bot2']) {
            const name = result.profiles[seat];
            const tally = profiles.get(name) || {
                played: 0,
                won: 0,
                first: 0,
                wonFirst: 0,
                close: 0,
                wonClose: 0
            };
            const won = result.winner === seat ? 1 : 0;
            tally.played++;
            tally.won += won;
            if (result.firstPlayer === seat) {
                tally.first++;
                tally.wonFirst += won;
            }

            if (isClose(result)) {
                tally.close++;
                tally.wonClose += won;
            }

            profiles.set(name, tally);
        }
    }

    if (profiles.size > 1) {
        console.log('\nWins by profile:');
        profiles.forEach((t, name) =>
            console.log(
                `  ${percent(t.won, t.played).padStart(4)}  ${name} (${t.won}/${t.played}; ` +
                    `${t.wonFirst}/${t.first} going first; ` +
                    `${percent(t.wonClose, t.close)} in close matchups, ${t.wonClose}/${t.close})`
            )
        );
    }

    console.log('\nWins by deck:');
    [...decks.entries()]
        .sort((a, b) => b[1].won / b[1].played - a[1].won / a[1].played)
        .forEach(([name, t]) =>
            console.log(`  ${percent(t.won, t.played).padStart(4)}  ${name} (${t.won}/${t.played})`)
        );

    if ([...matchups.values()].some((t) => t.played > 1)) {
        console.log('\nMatchups (wins for the first-named deck):');
        [...matchups.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([name, t]) => console.log(`  ${name}: ${t.won}/${t.played}`));
    }

    const stalls = countBy(results.flatMap((r) => r.stalls));
    if (stalls.length > 0) {
        console.log('\nStalls (prompts a bot could not answer):');
        stalls.forEach(([stall, count]) => console.log(`  ${count} x ${stall}`));
    }

    const waits = countBy(
        results.filter((r) => r.waitingOn).map((r) => r.waitingOn.steps.join(' > '))
    );
    if (waits.length > 0) {
        console.log('\nStalled games were waiting in:');
        waits.forEach(([wait, count]) => console.log(`  ${count} x ${wait}`));
    }

    const errors = countBy(results.flatMap((r) => r.errors.map((e) => e.split('\n')[0])));
    if (errors.length > 0) {
        console.log('\nErrors:');
        errors.forEach(([error, count]) => console.log(`  ${count} x ${error}`));
    }

    return {
        games: results.length,
        outcomes: Object.fromEntries(countBy(results.map((r) => r.outcome))),
        profiles: Object.fromEntries(profiles),
        decks: Object.fromEntries(decks),
        matchups: Object.fromEntries(matchups)
    };
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    // the engine's dice, shuffles and random choices all use Math.random
    const seed = (n) => {
        if (args.seed !== null) {
            Math.random = BotMatchups.seededRandom(args.seed + n);
        }
    };

    seed(0);
    const games = planGames(args);
    if (args.log) {
        fs.mkdirSync(args.log, { recursive: true });
    }

    const seats = [{ bot1: args.bot1, bot2: args.bot2 }];
    if (args.bot1 !== args.bot2) {
        seats.push({ bot1: args.bot2, bot2: args.bot1 });
    }

    const plays = games.flatMap((game, index) =>
        seats.map((profiles) => Object.assign({ game: index + 1, profiles }, game))
    );

    const runner = new BotGameRunner({ cards: loadCards(), maxRounds: args.rounds });
    const results = [];
    const start = Date.now();
    const limit = args['max-minutes'] * 60 * 1000;
    let lastProgress = start;
    let cutShort = false;
    for (const [index, { game, deck1, deck2, firstPlayer, profiles }] of plays.entries()) {
        const n = index + 1;
        // stop only between planned games, so each is played with every order of profiles
        if (index % seats.length === 0 && Date.now() - start > limit) {
            cutShort = true;
            break;
        }

        if (Date.now() - lastProgress >= 60 * 1000) {
            lastProgress = Date.now();
            const minutes = ((lastProgress - start) / 60000).toFixed(1);
            process.stderr.write(`${index}/${plays.length} games played in ${minutes} min\n`);
        }

        // seeded per planned game, so a game plays out the same whatever the games before it
        // did, and both profile orders start from the same shuffles
        seed(game);
        const started = Date.now();
        const result = runner.playGame(deck1, deck2, `bot-game-${n}`, { firstPlayer, profiles });
        result.decks = { bot1: deck1.name, bot2: deck2.name };
        result.profiles = profiles;
        result.ms = Date.now() - started;
        results.push(result);

        if (!args.quiet) {
            const winner = result.winner ? result.decks[result.winner] : '-';
            console.log(
                `${n}/${plays.length}. ${deck1.name} (${profiles.bot1}) vs ` +
                    `${deck2.name} (${profiles.bot2}) ` +
                    `(${result.decks[result.firstPlayer]} first): ${result.outcome}, ` +
                    `winner ${winner}, ${result.rounds} rounds, ${result.ms} ms`
            );
        }

        if (args.log) {
            fs.writeFileSync(
                path.join(args.log, `game-${n}.json`),
                JSON.stringify(result, null, 2)
            );
        }
    }

    if (cutShort) {
        console.log(
            `\nCUT SHORT: the ${args['max-minutes']}-minute limit (--max-minutes) was reached ` +
                `after ${results.length} of ${plays.length} games`
        );
    }

    const summary = printSummary(results);
    if (args.summary) {
        fs.writeFileSync(
            args.summary,
            JSON.stringify(
                Object.assign({ args, planned: plays.length, cutShort }, summary),
                null,
                2
            )
        );
    }
}

main();
