/*
 * Plays bot-vs-bot games between random precon decks and prints a summary: how games ended,
 * stalls (prompts a bot could not answer), errors, and wins for the first player.
 *
 *   node server/scripts/botGames.js [--games 20] [--group reborn] [--rounds 30] [--log <dir>]
 *
 * --group  a precon group name from PreconDataLoader (reborn, aparty, dualduel, ...)
 * --log    write each game's result and chat to <dir>/game-<n>.json
 */
// card errors are often deep in the engine's step pipeline
Error.stackTraceLimit = 40;

const fs = require('fs');
const path = require('path');

const BotGameRunner = require('../game/solo/BotGameRunner');
const { loadCards } = require('../services/CardDataLoader');
const { loadPrecons } = require('../services/PreconDataLoader');

function parseArgs(argv) {
    const args = { games: 20, group: 'reborn', rounds: 30, log: null };
    for (let i = 0; i < argv.length; i += 2) {
        const key = argv[i].replace(/^--/, '');
        if (!(key in args)) {
            throw new Error(`Unknown option ${argv[i]}`);
        }

        args[key] = typeof args[key] === 'number' ? Number(argv[i + 1]) : argv[i + 1];
    }

    return args;
}

function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
}

function countBy(items) {
    const counts = new Map();
    for (const item of items) {
        counts.set(item, (counts.get(item) || 0) + 1);
    }

    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function main() {
    const args = parseArgs(process.argv.slice(2));
    const decks = loadPrecons().filter((d) => d.groupName === args.group && !d.mode);
    if (decks.length < 2) {
        throw new Error(`Precon group ${args.group} has fewer than 2 player decks`);
    }

    if (args.log) {
        fs.mkdirSync(args.log, { recursive: true });
    }

    const runner = new BotGameRunner({ cards: loadCards(), maxRounds: args.rounds });
    const results = [];
    for (let i = 1; i <= args.games; i++) {
        const deck1 = pick(decks);
        const deck2 = pick(decks);
        const started = Date.now();
        const result = runner.playGame(deck1, deck2, `bot-game-${i}`);
        result.decks = { bot1: deck1.name, bot2: deck2.name };
        result.ms = Date.now() - started;
        results.push(result);

        const winner = result.winner ? `${result.winner} (${result.decks[result.winner]})` : '-';
        console.log(
            `${i}. ${deck1.name} vs ${deck2.name}: ${result.outcome}, winner ${winner}, ` +
                `${result.rounds} rounds, ${result.prompts} prompts, ${result.ms} ms`
        );

        if (args.log) {
            fs.writeFileSync(
                path.join(args.log, `game-${i}.json`),
                JSON.stringify(result, null, 2)
            );
        }
    }

    const won = results.filter((r) => r.outcome === 'won');
    const firstPlayerWins = won.filter((r) => r.winner === r.firstPlayer).length;
    console.log('\nOutcomes:');
    for (const [outcome, count] of countBy(results.map((r) => r.outcome))) {
        console.log(`  ${outcome}: ${count}`);
    }

    if (won.length > 0) {
        const rounds = won.reduce((sum, r) => sum + r.rounds, 0) / won.length;
        console.log(`Average rounds in finished games: ${rounds.toFixed(1)}`);
        console.log(`First player won ${firstPlayerWins} of ${won.length} finished games`);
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
}

main();
