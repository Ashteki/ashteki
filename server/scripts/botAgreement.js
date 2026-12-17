/*
 * How often the bot makes the choice a player made at the same position in a replay: at each
 * turn start in the replays, the player's first step of the turn (play a card, use a spell or
 * ability, a die power, meditate, attack, pass) against the first step the bot would take there.
 * See server/game/solo/ReplayAgreement.js and ReplayPosition.js.
 *
 *   node server/scripts/botAgreement.js [options]
 *
 *   --replays data/replays  a folder of .ashteki or .replay files; default data/replays
 *   --bot default           the bot profile asked (server/game/solo/BotProfile.js)
 *   --versus <profile>      also ask this profile, and count the positions where the two choose
 *                           differently (a decision-difference count: a change that alters few
 *                           decisions cannot show in a win rate)
 *   --player P13            only the positions of this player
 *   --examples 0            list this many disagreements (the player's step, then the bot's)
 *
 * Player names are never printed: players get pseudonyms (P01, ...), kept the same across runs
 * in pseudonyms.json in the replay folder (see ReplayFile.js).
 */
const path = require('path');
const { Pseudonyms, readReplayFile, replayFiles } = require('../game/solo/ReplayFile');
const ReplayPosition = require('../game/solo/ReplayPosition');
const {
    turnStarts,
    playerStep,
    botView,
    compare,
    sameStep,
    describeStep
} = require('../game/solo/ReplayAgreement');
const { phoenixbornDamage, planOf } = require('../game/solo/WinPlan');
const { getProfile } = require('../game/solo/BotProfile');
const { loadCards } = require('../services/CardDataLoader');

function parseArgs(argv) {
    const args = {
        replays: 'data/replays',
        bot: 'default',
        versus: null,
        player: null,
        examples: 0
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
    if (args.versus) {
        getProfile(args.versus);
    }

    return args;
}

const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : '-');

/**
 * Agreement counts for a group of positions.
 */
class Tally {
    constructor() {
        this.positions = 0;
        this.kind = 0;
        this.exact = 0;
        this.top3 = 0;
        this.listed = 0;
        this.botKinds = {};
    }

    add(result, botStep) {
        this.positions++;
        this.kind += result.kind ? 1 : 0;
        this.exact += result.exact ? 1 : 0;
        this.top3 += result.rank && result.rank <= 3 ? 1 : 0;
        this.listed += result.rank ? 1 : 0;
        this.botKinds[botStep.kind] = (this.botKinds[botStep.kind] || 0) + 1;
    }

    cells() {
        return [
            String(this.positions),
            percent(this.kind, this.positions),
            percent(this.exact, this.positions),
            percent(this.top3, this.positions),
            percent(this.listed, this.positions)
        ];
    }

    topBotKinds(count = 3) {
        return Object.entries(this.botKinds)
            .sort((a, b) => b[1] - a[1])
            .slice(0, count)
            .map(([kind, n]) => `${kind} ${percent(n, this.positions)}`)
            .join(', ');
    }
}

function group(map, key) {
    if (!map.has(key)) {
        map.set(key, new Tally());
    }

    return map.get(key);
}

const Header = ['Positions', 'Kind', 'Exact', 'Top 3', 'Listed'];

function printTable(title, rows, label = 24, extra = null) {
    console.log(`\n${title}`);
    console.log(
        ''.padEnd(label) +
            Header.map((h) => h.padStart(10)).join('') +
            (extra ? `  ${extra.title}` : '')
    );
    for (const [name, tally] of rows) {
        console.log(
            String(name).padEnd(label) +
                tally
                    .cells()
                    .map((c) => c.padStart(10))
                    .join('') +
                (extra ? `  ${extra.cell(name, tally)}` : '')
        );
    }
}

// the plan each player's damage to the other's phoenixborn shows in a game, by pseudonym
function playerPlans(replay, cardsByName) {
    const damage = phoenixbornDamage(replay, cardsByName);
    const names = [replay.first, replay.second];
    return Object.fromEntries(
        names.map((name) => {
            const other = names.find((n) => n !== name);
            const plan = planOf(damage[other]);
            return [name, plan.plan === 'mixed' ? `mixed (${plan.parts.join(' + ')})` : plan.plan];
        })
    );
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cards = loadCards();
    const all = Array.isArray(cards) ? cards : Object.values(cards);
    const byName = new Map(all.map((c) => [c.name, c]));
    const builder = new ReplayPosition({ cards: all });
    const pseudonyms = new Pseudonyms(path.join(args.replays, 'pseudonyms.json'));

    const overall = new Tally();
    const byKind = new Map();
    const byRound = new Map();
    const byPlayer = new Map();
    const byPlan = new Map();
    const phoenixborns = new Map();
    const examples = [];
    const skipped = { notShown: 0, errors: 0 };
    const errors = {};
    let approximate = 0;
    const versus = { positions: 0, differ: 0, agree: 0, exact: 0 };

    for (const file of replayFiles(args.replays)) {
        const replay = await readReplayFile(file, pseudonyms);
        const plans = playerPlans(replay, byName);
        for (const position of turnStarts(replay)) {
            if (args.player && position.player !== args.player) {
                continue;
            }

            const step = playerStep(replay, position.index, position.player);
            if (!step) {
                skipped.notShown++;
                continue;
            }

            const snapshot = replay.snapshots[position.index];
            let view;
            let built;
            try {
                built = builder.build(replay, snapshot, { profile: args.bot });
                view = botView(built);
            } catch (error) {
                skipped.errors++;
                const key = String(error.stack || error)
                    .split('\n')
                    .slice(0, 2)
                    .join(' ');
                errors[key] = (errors[key] || 0) + 1;
                continue;
            }

            if (built.mismatches.length > 0 || built.lost.length > 0) {
                approximate++;
            }

            const result = compare(view, step);
            overall.add(result, view.step);
            group(byKind, step.kind).add(result, view.step);
            group(byRound, position.round >= 4 ? '4+' : String(position.round)).add(
                result,
                view.step
            );
            group(byPlayer, position.player).add(result, view.step);
            group(byPlan, plans[position.player]).add(result, view.step);
            const pb = snapshot.state.players[position.player].phoenixborn.name;
            phoenixborns.set(
                position.player,
                new Set([...(phoenixborns.get(position.player) || []), pb])
            );
            if (!result.exact && examples.length < args.examples) {
                examples.push(
                    `${position.player} round ${position.round} (${pb}): ${describeStep(
                        step
                    )}  |  bot: ${describeStep(view.step)}` +
                        (result.rank ? ` (player's step is its choice ${result.rank})` : '')
                );
            }

            if (args.versus) {
                try {
                    const other = botView(
                        builder.build(replay, snapshot, { profile: args.versus })
                    );
                    versus.positions++;
                    versus.differ += sameStep(other.step, view.step) ? 0 : 1;
                    const otherResult = compare(other, step);
                    versus.agree += otherResult.kind ? 1 : 0;
                    versus.exact += otherResult.exact ? 1 : 0;
                } catch (error) {
                    // counted under the first profile's errors if it is the position's fault
                }
            }
        }
    }

    pseudonyms.save();

    console.log(
        `Bot profile ${args.bot} at ${overall.positions} turn starts` +
            (args.player ? ` of ${args.player}` : '') +
            `; ${skipped.notShown} left out (the replay does not show the turn's first step), ` +
            `${skipped.errors} errors; ${approximate} rebuilt approximately (a card, die or ` +
            `lasting effect the engine could not place).`
    );
    console.log(
        "Kind: the bot's first step is the same kind as the player's (play an ally, use a " +
            'spell, attack the phoenixborn...). Exact: the same card or target too. Top 3 and ' +
            "Listed: the player's step is among the bot's 3 best actions, or among all those it " +
            'would take (attacks, meditating and passing are never listed).'
    );
    printTable('Overall', [['All', overall]]);
    printTable(
        "By the player's step",
        [...byKind.entries()].sort((a, b) => b[1].positions - a[1].positions),
        24,
        { title: 'The bot instead', cell: (name, tally) => tally.topBotKinds() }
    );
    printTable(
        'By round',
        [...byRound.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    );
    printTable(
        "By the player's plan in the game (the damage they dealt)",
        [...byPlan.entries()].sort((a, b) => b[1].positions - a[1].positions)
    );
    printTable(
        'By player',
        [...byPlayer.entries()].sort((a, b) => a[0].localeCompare(b[0])),
        8,
        {
            title: 'Phoenixborn',
            cell: (name) => [...phoenixborns.get(name)].join(', ')
        }
    );

    if (args.versus) {
        console.log(
            `\nAgainst ${args.versus}: the two choose differently at ${versus.differ} of ` +
                `${versus.positions} positions (${percent(versus.differ, versus.positions)}). ` +
                `${args.versus} agrees with the player on kind ${percent(
                    versus.agree,
                    versus.positions
                )}, ` +
                `exactly ${percent(versus.exact, versus.positions)}.`
        );
    }

    if (Object.keys(errors).length > 0) {
        console.log('\nErrors:');
        for (const [error, count] of Object.entries(errors)) {
            console.log(`  ${count} x ${error}`);
        }
    }

    if (examples.length > 0) {
        console.log('\nDisagreements:');
        examples.forEach((line) => console.log(`  ${line}`));
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
