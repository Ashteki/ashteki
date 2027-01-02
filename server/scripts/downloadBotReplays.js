/**
 * Downloads the replays of people's games against the lobby bot into data/replays/, as the
 * Matches page saves them: a .ashteki zip holding <gameId>.replay, named
 * "<gameId> - <player>.ashteki". Replays already there are skipped.
 *
 *   node server/scripts/downloadBotReplays.js [--date YYYY-MM-DD] [--days N]
 *       [--out data/replays] [--host https://ashteki.com] [--token <jwt>]
 *
 * The list of games (GET /api/bot/games) needs the host's botGamesKey: config/local.json5 or
 * BOT_GAMES_KEY here, and the same BOT_GAMES_KEY on the lobby. A site admin's login token does
 * too (--token or ASHTEKI_TOKEN), but lasts only a few minutes. --date is the last day to fetch
 * (default today, UTC) and --days how many days up to it (default 1).
 */
const fs = require('fs');
const path = require('path');
const config = require('config');
const JSZip = require('jszip');

function parseArgs(argv) {
    const args = {};
    for (let i = 0; i < argv.length; i++) {
        if (argv[i].startsWith('--')) {
            args[argv[i].slice(2)] = argv[i + 1];
            i++;
        }
    }

    return args;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const token = args.token || process.env.ASHTEKI_TOKEN || config.botGamesKey;
    const host = (args.host || 'https://ashteki.com').replace(/\/$/, '');
    const outDir = path.resolve(args.out || path.join(__dirname, '../../data/replays'));
    const lastDay = args.date || new Date().toISOString().slice(0, 10);
    const days = Number(args.days) > 0 ? Number(args.days) : 1;

    if (!token) {
        console.error('Set botGamesKey in config/local.json5, or give a login token with --token');
        process.exit(1);
    }

    const end = new Date(lastDay + 'T00:00:00Z');
    end.setUTCDate(end.getUTCDate() + 1);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days);
    const months = Math.max(1, Math.ceil((Date.now() - start.getTime()) / (30 * 86400000)) + 1);

    const res = await fetch(`${host}/api/bot/games?months=${months}`, {
        headers: { Authorization: 'Bearer ' + token }
    });
    if (!res.ok) {
        console.error(`Listing bot games failed: ${res.status} ${await res.text()}`);
        process.exit(1);
    }

    const { games } = await res.json();
    const wanted = games.filter((g) => {
        const started = new Date(g.startedAt);
        return started >= start && started < end;
    });
    console.log(
        `${wanted.length} bot games from ${start.toISOString().slice(0, 10)} to ${lastDay}`
    );

    fs.mkdirSync(outDir, { recursive: true });
    for (const game of wanted) {
        const name = `${game.gameId} - ${game.human.replace(/[<>:"/\\|?*]/g, '_')}.ashteki`;
        const file = path.join(outDir, name);
        if (fs.existsSync(file)) {
            console.log(`exists  ${name}`);
            continue;
        }

        const replayRes = await fetch(`${host}/api/game/${game.gameId}/replay/`);
        const body = Buffer.from(await replayRes.arrayBuffer());
        let replay;
        try {
            replay = JSON.parse(body.toString()).replay;
        } catch {
            replay = null;
        }

        if (!replayRes.ok || !replay) {
            console.log(`no replay  ${game.gameId} (${game.human})`);
            continue;
        }

        const zip = new JSZip();
        zip.file(game.gameId + '.replay', body, { binary: true });
        fs.writeFileSync(
            file,
            await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
        );
        console.log(`saved  ${name}  (${game.result || 'no result'} won, ${game.rounds} rounds)`);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
