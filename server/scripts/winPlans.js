/*
 * How each game in the replays was won: where the damage to the loser's phoenixborn came from
 * (battlefield, burn or fatigue; see server/game/solo/WinPlan.js), then each player's wins and
 * losses by plan, and the share of the damage they dealt by plan, with their burn cards.
 *
 *   node server/scripts/winPlans.js [--replays data/replays]
 *
 * Player names are never printed: players get pseudonyms (P01, ...), kept the same across runs
 * in pseudonyms.json in the replay folder (see ReplayFile.js).
 */
const path = require('path');
const { Pseudonyms, readReplayFile, replayFiles, winner } = require('../game/solo/ReplayFile');
const { phoenixbornDamage, winPlan, Plans } = require('../game/solo/WinPlan');
const { loadCards } = require('../services/CardDataLoader');

function parseArgs(argv) {
    const args = { replays: 'data/replays' };
    for (let i = 0; i < argv.length; i++) {
        const key = argv[i].replace(/^--/, '');
        if (!(key in args)) {
            throw new Error(`Unknown option ${argv[i]}`);
        }

        args[key] = argv[++i];
    }

    return args;
}

const percent = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : '-');

function planLabel(result) {
    return result.plan === 'mixed' ? `mixed (${result.parts.join(' + ')})` : result.plan;
}

function topSources(sources, count = 3) {
    return Object.entries(sources)
        .sort((a, b) => b[1] - a[1])
        .slice(0, count)
        .map(([card, n]) => `${card} ${n}`)
        .join(', ');
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const cards = loadCards();
    const all = Array.isArray(cards) ? cards : Object.values(cards);
    const byName = new Map(all.map((c) => [c.name, c]));
    const byId = new Map(all.map((c) => [c.stub || c.id, c]));
    const pseudonyms = new Pseudonyms(path.join(args.replays, 'pseudonyms.json'));

    const players = new Map();
    const player = (name) => {
        if (!players.has(name)) {
            players.set(name, {
                games: 0,
                wins: {},
                losses: {},
                dealt: { battlefield: 0, burn: 0, fatigue: 0, unknown: 0 },
                sources: {},
                phoenixborns: new Set()
            });
        }

        return players.get(name);
    };

    console.log(
        'Games (damage to the loser: battlefield / burn / fatigue / unknown; self-inflicted apart):'
    );
    for (const file of replayFiles(args.replays)) {
        const replay = await readReplayFile(file, pseudonyms);
        const won = winner(replay);
        if (!won) {
            console.log(`  ${replay.first} v ${replay.second}: no winner`);
            continue;
        }

        const result = winPlan(replay, won, byName, byId);
        const d = result.damage;
        console.log(
            `  ${result.winner} (${result.winnerPhoenixborn}) beat ${result.loser} (${result.loserPhoenixborn}), ` +
                `round ${result.round}, ${result.ended} at ${result.damageTaken}/${result.life}: ` +
                `${d.battlefield} / ${d.burn} / ${d.fatigue} / ${d.unknown}` +
                (d.self ? ` (+${d.self} self)` : '') +
                ` -> ${planLabel(result)}` +
                (d.burn ? ` [burn: ${topSources(d.sources)}]` : '')
        );

        const label = planLabel(result);
        const w = player(result.winner);
        const l = player(result.loser);
        w.wins[label] = (w.wins[label] || 0) + 1;
        l.losses[label] = (l.losses[label] || 0) + 1;

        // damage each dealt to the other's phoenixborn, won or lost
        const damage = phoenixbornDamage(replay, byName);
        for (const [name, other] of [
            [result.winner, result.loser],
            [result.loser, result.winner]
        ]) {
            const p = player(name);
            p.games++;
            const state = replay.snapshots[replay.snapshots.length - 1].state;
            p.phoenixborns.add(state.players[name].phoenixborn.name);
            for (const key of [...Plans, 'unknown']) {
                p.dealt[key] += damage[other][key];
            }

            for (const [card, n] of Object.entries(damage[other].sources)) {
                p.sources[card] = (p.sources[card] || 0) + n;
            }
        }
    }

    pseudonyms.save();

    console.log('\nPlayers (wins and losses by plan; share of the damage they dealt, all games):');
    const names = [...players.keys()].sort();
    for (const name of names) {
        const p = players.get(name);
        const total = Object.values(p.dealt).reduce((a, b) => a + b, 0);
        const list = (counts) =>
            Object.entries(counts)
                .map(([plan, n]) => `${n} ${plan}`)
                .join(', ') || '-';
        console.log(
            `  ${name} (${[...p.phoenixborns].join(', ')}), ${p.games} games. Won: ${list(
                p.wins
            )}. ` +
                `Lost to: ${list(p.losses)}. Dealt: battlefield ${percent(
                    p.dealt.battlefield,
                    total
                )}, ` +
                `burn ${percent(p.dealt.burn, total)}, fatigue ${percent(p.dealt.fatigue, total)}` +
                (p.dealt.burn ? ` [burn: ${topSources(p.sources, 4)}]` : '')
        );
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
