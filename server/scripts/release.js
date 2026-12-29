/*eslint no-console:0 */
// npm run release: check the live site for games, then push master to every deploy branch.
// Deploying restarts the lobby and the game nodes, which loses any game in progress.
// npm run release -- --yes skips the question (it still prints the counts).
// npm run release -- --lobby pushes to master and the lobby's branch only. The game nodes keep
// running, and so do their games, so it doesn't ask. For changes the game nodes don't need.
const readline = require('readline');
const { spawnSync } = require('child_process');

const statusUrl = process.env.RELEASE_STATUS_URL || 'https://ashteki.com/api/status';
const nodeBranches = ['gamenode1', 'gamenode_2'];
const lobbyBranch = 'lobby_prod';

/**
 * The git arguments that push master to the deploy branches: all of them, or only the lobby's.
 */
function getPushArgs(lobbyOnly = false) {
    const branches = lobbyOnly ? [lobbyBranch] : [...nodeBranches, lobbyBranch];
    return ['push', '--atomic', 'origin', 'master', ...branches.map((b) => `master:${b}`)];
}

/**
 * Turns the /api/status answer (or the failure to get one) into a message and whether to ask
 * before pushing. `body` is the parsed JSON, or undefined if there was none.
 */
function assessStatus(body, error, url = statusUrl) {
    if (error || !body || typeof body.runningGames !== 'number') {
        const reason = error ? error.message : 'the answer was not a game count';
        return {
            ask: true,
            message: `Could not check for games at ${url} (${reason}).`
        };
    }

    const running = body.runningGames;
    const pending = body.pendingGames || 0;
    const message = `${running} game(s) in progress, ${pending} waiting to start.`;
    return { ask: running > 0 || pending > 0, message: message };
}

async function fetchStatus(url = statusUrl) {
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) {
            return assessStatus(undefined, new Error(`HTTP ${response.status}`), url);
        }

        // before /api/status is deployed, the site answers with its HTML page
        const body = await response.json().catch(() => undefined);
        return assessStatus(body, undefined, url);
    } catch (err) {
        return assessStatus(undefined, err, url);
    }
}

function confirm(question) {
    if (!process.stdin.isTTY) {
        return Promise.resolve(false);
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
        rl.question(question, (answer) => {
            rl.close();
            resolve(/^y(es)?$/i.test(answer.trim()));
        });
    });
}

async function main() {
    const yes = process.argv.includes('--yes');
    const lobbyOnly = process.argv.includes('--lobby');
    const status = await fetchStatus();
    console.log(status.message);

    if (lobbyOnly) {
        console.log('Releasing the lobby only: games in progress carry on.');
    } else if (status.ask && !yes) {
        const go = await confirm('Deploying ends these games. Release anyway? [y/N] ');
        if (!go) {
            console.log('Release cancelled. Nothing was pushed.');
            process.exitCode = 1;
            return;
        }
    }

    const result = spawnSync('git', getPushArgs(lobbyOnly), { stdio: 'inherit' });
    process.exitCode = result.status === null ? 1 : result.status;
}

if (require.main === module) {
    main();
}

module.exports = { assessStatus, fetchStatus, getPushArgs };
