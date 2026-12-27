/**
 * Converts the replays from before December 2026, a document per step holding the full state, to
 * one document a game in the format of server/replayFormat.js, and deletes the old documents.
 *
 *   node server/scripts/game/convertOldReplays.js [--limit N]            # dry run: writes nothing
 *   node server/scripts/game/convertOldReplays.js --write [--limit N]    # converts
 *
 * The dry run counts the old replays and tries the conversion on N of them (10 by default, spread
 * over the collection), with every check but the read back. --write converts all of them, or N.
 *
 * Each game is done on its own: its steps are converted, compared one by one with the old ones,
 * saved, read back, and only then are the old documents deleted. A game that fails a check is
 * reported and left as it is. It can be stopped at any time and run again to go on.
 *
 * The database is MONGO_URL. Run deleteOldReplays.js first, so there are fewer to convert.
 */
const assert = require('assert');
const { MongoClient } = require('mongodb');
const jsondiffpatch = require('jsondiffpatch');

const ReplayRecorder = require('../../gamenode/ReplayRecorder');
const { DELTAS, unpackReplay } = require('../../replayFormat');

const BATCH = 20;
const OLD = { format: { $ne: DELTAS } };

/**
 * The ids of a game's old documents in the order the steps were made. They were not always stored
 * in that order, as each was saved without waiting for the one before.
 */
async function oldStepIds(replays, gameId) {
    const docs = await replays.find({ gameId, ...OLD }, { projection: { timeStamp: 1 } }).toArray();
    const key = ({ _id }) => _id.toString();
    return docs
        .sort((a, b) => a.timeStamp - b.timeStamp || (key(a) < key(b) ? -1 : 1))
        .map((doc) => doc._id);
}

/**
 * A game's old documents as one new one. Throws if any step would differ. Only a few of the
 * states are in memory at a time, as a game's can take over 100 MB.
 */
async function convertGame(replays, gameId, ids) {
    const recorder = new ReplayRecorder(gameId);
    let oldBytes = 0;
    let timeStamp;
    let state;

    for (let i = 0; i < ids.length; i += BATCH) {
        const batchIds = ids.slice(i, i + BATCH);
        const docs = await replays.find({ _id: { $in: batchIds } }).toArray();
        const byId = new Map(docs.map((doc) => [doc._id.toString(), doc]));

        for (const id of batchIds) {
            const doc = byId.get(id.toString());
            assert(doc?.state?.players, `step ${id} has no game state`);
            recorder.add(doc.tag, doc.state);

            // what a reader of the new step gets
            const step = JSON.parse(recorder.steps[recorder.steps.length - 1]);
            if (step.state) {
                state = step.state;
            } else if (step.delta) {
                state = jsondiffpatch.patch(state, step.delta);
            }

            const json = JSON.stringify(doc.state);
            oldBytes += json.length;
            assert(
                step.tag === doc.tag && same(state, JSON.parse(json)),
                `step ${id} is not the same converted`
            );
            timeStamp = doc.timeStamp;
        }
    }

    assert(recorder.steps.length === ids.length, 'the number of steps differs');
    const data = Buffer.from(recorder.pack().data, 'base64');
    assert(
        same(
            unpackReplay(data).steps,
            recorder.steps.map((step) => JSON.parse(step))
        ),
        'the packed steps differ'
    );

    // timeStamp is the game's own, for deleteOldReplays.js
    return { doc: { gameId, format: DELTAS, timeStamp, steps: ids.length, data }, oldBytes };
}

function same(a, b) {
    try {
        assert.deepStrictEqual(a, b);
        return true;
    } catch {
        return false;
    }
}

/**
 * Converts one game, or with write false only tries to.
 * @returns {Promise<{ steps: number, oldBytes: number, newBytes: number }>}
 */
async function processGame(replays, gameId, write) {
    const ids = await oldStepIds(replays, gameId);
    const filter = { gameId, format: DELTAS };
    const existing = await replays.findOne(filter, { projection: { converted: 1 } });
    // converted is false until the saved document has been checked, and new games don't have it
    assert(!existing || 'converted' in existing, 'it has a replay in the new format as well');

    if (existing?.converted) {
        // stopped while deleting: the rest of the old steps can go
        if (write) {
            await replays.deleteMany({ _id: { $in: ids } });
        }

        return { steps: ids.length, oldBytes: 0, newBytes: 0 };
    }

    const { doc, oldBytes } = await convertGame(replays, gameId, ids);
    if (write) {
        await replays.replaceOne(filter, { ...doc, converted: false }, { upsert: true });
        const saved = await replays.findOne(filter, { promoteBuffers: true });
        assert(saved && doc.data.equals(saved.data), 'the saved replay differs');
        await replays.updateOne(filter, { $set: { converted: true } });
        await replays.deleteMany({ _id: { $in: ids } });
    }

    return { steps: ids.length, oldBytes, newBytes: doc.data.length };
}

/**
 * The ids of the games with old documents. Goes by the gameId index, so it doesn't read the states.
 */
async function oldGames(replays) {
    const games = [];
    let skipped = 0;
    for (const gameId of await replays.distinct('gameId')) {
        if (!gameId) {
            skipped++;
        } else if (await replays.findOne({ gameId, ...OLD }, { projection: { _id: 1 } })) {
            games.push(gameId);
        }
    }

    return { games, skipped };
}

// n of the list, spread evenly over it
function spread(list, n) {
    return n >= list.length
        ? list
        : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]);
}

async function convertAll(replays, { write = false, limit, log = console.log } = {}) {
    const { games, skipped } = await oldGames(replays);
    log(`${games.length} games have replays in the old format`);
    if (skipped) {
        log('some documents have no gameId: they are left alone');
    }

    const chosen = spread(games, limit ?? (write ? Infinity : 10));
    const total = { games: 0, failed: 0, steps: 0, oldBytes: 0, newBytes: 0 };
    const start = Date.now();
    for (const [i, gameId] of chosen.entries()) {
        try {
            const result = await processGame(replays, gameId, write);
            total.games++;
            total.steps += result.steps;
            total.oldBytes += result.oldBytes;
            total.newBytes += result.newBytes;
            log(
                `${i + 1}/${chosen.length} ${gameId}: ${result.steps} steps, ` +
                    `${mb(result.oldBytes)} -> ${mb(result.newBytes)}`
            );
        } catch (err) {
            total.failed++;
            log(`${i + 1}/${chosen.length} ${gameId}: FAILED, left as it is: ${err.message}`);
        }
    }

    const seconds = (Date.now() - start) / 1000;
    log(
        `${write ? 'converted' : 'dry run, nothing written: could convert'} ${total.games} games ` +
            `(${total.steps} steps), ${total.failed} failed, ${mb(total.oldBytes)} of JSON -> ` +
            `${mb(total.newBytes)}, ${seconds.toFixed(0)}s`
    );
    if (!write && chosen.length) {
        const minutes = ((seconds / chosen.length) * games.length) / 60;
        log(`all ${games.length} would take about ${Math.ceil(minutes)} minutes`);
    }

    return total;
}

function mb(bytes) {
    return `${(bytes / 1e6).toFixed(2)} MB`;
}

function parseArgs(argv) {
    const args = { write: false };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--write') {
            args.write = true;
        } else if (argv[i] === '--limit' && /^[1-9]\d*$/.test(argv[i + 1])) {
            args.limit = Number(argv[++i]);
        } else {
            throw new Error(`Unknown or incomplete option: ${argv[i]}`);
        }
    }

    return args;
}

async function logSize(db) {
    const { count, size, storageSize } = await db.command({ collStats: 'replays' });
    console.log(`replays: ${count} documents, ${mb(size)}, ${mb(storageSize)} on disk`);
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki');
    try {
        const db = client.db();
        const replays = db.collection('replays');
        console.log(`database ${db.databaseName}${args.write ? '' : ' (dry run)'}`);
        await logSize(db);

        // the lobby makes this index the first time it saves or reads a replay
        const indexes = await replays.indexes();
        if (!indexes.some((index) => Object.keys(index.key)[0] === 'gameId')) {
            throw new Error('No index on gameId yet: open any replay on the site, then try again');
        }

        const total = await convertAll(replays, args);
        if (args.write) {
            await logSize(db);
        }

        process.exitCode = total.failed ? 1 : 0;
    } finally {
        await client.close();
    }
}

if (require.main === module) {
    main().catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    });
}

module.exports = { convertAll };
