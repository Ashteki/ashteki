/**
 * Works out each player's year in review, and the whole site's, from the year's finished games
 * (server/yearReview.js), and saves them in the yearReviews collection.
 *
 *   node server/scripts/game/yearReviews.js 2026                  # dry run: writes nothing
 *   node server/scripts/game/yearReviews.js 2026 --player <name>  # and prints the player's
 *   node server/scripts/game/yearReviews.js 2026 --write          # saves them
 *
 * There is one document a player: { year, username, generatedAt, ... }, and the site's has a
 * username of null. Run again, it replaces the year's. Only reads the games.
 *
 * The database is MONGO_URL.
 */
const { MongoClient } = require('mongodb');
const hideCredentials = require('../hideCredentials.js');
const { loadCards } = require('../../services/CardDataLoader');
const { loadPrecons } = require('../../services/PreconDataLoader');
const { toObjectId } = require('../../services/db');
const { isRestricted } = require('../../services/ReleaseDates');
const { cardFinder, gameFacts, yearReviews } = require('../../yearReview');

// A year's games (by when they started, in UTC) that someone won
function yearQuery(year) {
    return {
        startedAt: { $gte: new Date(Date.UTC(year, 0)), $lt: new Date(Date.UTC(year + 1, 0)) },
        finishedAt: { $ne: null },
        winner: { $ne: null },
        winReason: { $ne: 'Agreement' },
        gameType: { $ne: 'beginner' }
    };
}

/**
 * Adds what the records don't have of the decks: their names, in records since 4 May 2026, and
 * their dice, in league games' since 27 December 2026. They are those the decks have now, and a
 * deck deleted since has neither.
 */
async function addDeckDetails(db, facts) {
    const players = facts
        .flatMap((game) => game.players)
        .filter(({ deckid, deckName, dicepool }) => deckid && !(deckName && dicepool));
    const ids = [...new Set(players.map(({ deckid }) => deckid))];
    const found = new Map(loadPrecons().map((deck) => [String(deck.precon_id), deck]));
    const decks = await db
        .collection('decks')
        .find({ _id: { $in: ids.map(toObjectId) } }, { projection: { name: 1, dicepool: 1 } })
        .toArray();
    for (const deck of decks) {
        found.set(String(deck._id), deck);
    }

    for (const player of players) {
        const deck = found.get(player.deckid);
        player.deckName = player.deckName || deck?.name;
        player.dicepool = player.dicepool || deck?.dicepool;
    }
}

async function makeReviews(db, year, cards) {
    const findCard = cardFinder(cards);
    const facts = [];
    // one at a time, as the chats are large
    const projection = {
        auditReport: 0,
        'decks.phoenixborn': 0,
        'decks.cards': 0,
        'decks.conjurations': 0
    };
    const games = db.collection('games').find(yearQuery(year), { projection, batchSize: 100 });
    for await (const game of games) {
        const fact = gameFacts(game, findCard);
        if (fact) {
            facts.push(fact);
        }
    }

    await addDeckDetails(db, facts);
    return yearReviews(facts, cards);
}

async function saveReviews(db, year, { players, community }, generatedAt = new Date()) {
    if (!players.size) {
        throw new Error(`No games in ${year}: nothing saved`);
    }

    const collection = db.collection('yearReviews');
    await collection.createIndex({ year: 1, username: 1 }, { unique: true });
    const reviews = [[null, community], ...players];
    await collection.bulkWrite(
        reviews.map(([username, review]) => ({
            replaceOne: {
                filter: { year, username },
                replacement: { year, username, generatedAt, ...review },
                upsert: true
            }
        })),
        { ignoreUndefined: true }
    );
    // those of an earlier run for players who no longer have games in the year
    await collection.deleteMany({ year, generatedAt: { $lt: generatedAt } });

    return reviews.length;
}

function parseArgs(argv) {
    const args = { write: false };
    for (let i = 0; i < argv.length; i++) {
        if (argv[i] === '--write') {
            args.write = true;
        } else if (argv[i] === '--player' && argv[i + 1]) {
            args.player = argv[++i];
        } else if (!args.year && /^20\d\d$/.test(argv[i])) {
            args.year = Number(argv[i]);
        } else {
            throw new Error(`Unknown or incomplete option: ${argv[i]}`);
        }
    }

    if (!args.year) {
        throw new Error('Which year? node server/scripts/game/yearReviews.js 2026');
    }

    return args;
}

const print = (value) => console.log(JSON.stringify(value, null, 2));

async function main() {
    const { year, player, write } = parseArgs(process.argv.slice(2));
    const mongoUrl = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/ashteki';
    console.log(`attached to: ${hideCredentials(mongoUrl)}${write ? '' : ' (dry run)'}`);
    if (Date.now() < Date.UTC(year + 1, 0)) {
        console.log(`${year} isn't over yet`);
    }

    const now = new Date();
    const cards = loadCards().filter((card) => !isRestricted(card, now));
    const client = new MongoClient(mongoUrl);
    try {
        const db = client.db();
        const reviews = await makeReviews(db, year, cards);
        console.log(`the site's ${year}:`);
        print(reviews.community);
        const countPlayers = (gamesOf) => {
            const played = [...reviews.players.values()].map(gamesOf);
            return [1, 5, 10, 25, 50, 100]
                .map((least) => `${least}+: ${played.filter((games) => games >= least).length}`)
                .join(', ');
        };
        console.log(`players by games against people: ${countPlayers(({ games }) => games)}`);
        console.log(`players by solo games: ${countPlayers(({ solo }) => solo.games)}`);

        if (player) {
            const name = [...reviews.players.keys()].find(
                (key) => key.toLowerCase() === player.toLowerCase()
            );
            console.log(name ? `${name}'s ${year}:` : `${player} has no games in ${year}`);
            if (name) {
                print(reviews.players.get(name));
            }
        }

        if (write) {
            console.log(`saved ${await saveReviews(db, year, reviews)} reviews`);
        } else {
            console.log('dry run, nothing written: add --write to save');
        }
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

module.exports = { makeReviews, parseArgs, saveReviews };
