const logger = require('../log.js');
const { mainDb } = require('./db');
const dayjs = require('dayjs');
const DummyUser = require('../models/DummyUser');

// the computer's players, who don't count as using a deck
const dummyNames = [
    DummyUser.CHIMERA_USERNAME,
    DummyUser.DRAGONBORN_USERNAME,
    DummyUser.BOT_USERNAME
];

// A finished game's chat is most of its record, so only getGameById and getAllGames read it. They
// are also the only ones to read a league game's decks.
const forLists = { chat: 0, decks: 0 };

class GameService {
    // db is for tests
    constructor(configService, db) {
        db = db || mainDb(configService);
        this.games = db.collection('games');
        this.replays = db.collection('replays');
    }

    // Without these, finding a player's games, a game or a league pairing's game reads the whole
    // collection. Does nothing once they exist.
    indexGames() {
        if (!this.gamesIndexed) {
            this.gamesIndexed = true;
            Promise.all([
                this.games.createIndex({ 'players.name': 1, startedAt: -1 }),
                this.games.createIndex({ gameId: 1 }),
                this.games.createIndex({ 'pairing.id': 1 }, { sparse: true }),
                // few games have a label
                this.games.createIndex(
                    { label: 1, startedAt: -1 },
                    { partialFilterExpression: { label: { $gt: '' } } }
                )
            ]).catch((err) => {
                this.gamesIndexed = false;
                logger.error('Unable to index games', err);
            });
        }
    }

    /**
     * The games matching a query, latest finished first, with chat only true or false: whether
     * the game has any. The database works that out, so the chat itself isn't sent.
     */
    findGamesForList(findSpec) {
        return this.games
            .aggregate([
                { $match: findSpec },
                { $unset: 'decks' },
                { $set: { chat: { $gt: [{ $ifNull: ['$chat', ''] }, ''] } } },
                { $sort: { finishedAt: -1 } }
            ])
            .toArray();
    }

    create(game) {
        // insertOne gives game its _id
        return this.games
            .insertOne(game)
            .then(() => game)
            .catch((err) => {
                logger.error('Unable to create game', err);
                throw new Error('Unable to create game');
            });
    }

    update(game) {
        this.indexGames();
        let properties = {
            startedAt: new Date(game.startedAt),
            players: game.players,
            winner: game.winner,
            winReason: game.winReason,
            finishedAt: new Date(game.finishedAt),
            auditReport: game.auditReport,
            chat: game.chat,
            saveReplay: game.saveReplay,
            round: game.round,
            firstPlayer: game.firstPlayer,
            version: game.version
        };
        return this.games.updateOne({ gameId: game.gameId }, { $set: properties }).catch((err) => {
            logger.error('Unable to update game', err);
            throw new Error('Unable to update game');
        });
    }

    /**
     * The games a player (by name) played that started after `from`, without their chat.
     */
    findByPlayerName(name, from) {
        this.indexGames();
        return this.games
            .find(
                { 'players.name': name, startedAt: { $gt: from } },
                { sort: { startedAt: -1 }, projection: forLists }
            )
            .toArray()
            .catch((err) => {
                logger.error('Unable to get games of', name, err);
                throw new Error('Unable to get games');
            });
    }

    /**
     * Whether a player (or anyone other than the owner, without one) has played a published deck.
     * A player in a finished game's record has the shareId of the deck if it was a published one.
     */
    async hasPlayedShare(share, username) {
        this.indexSharePlays();
        const game = await this.games.findOne(
            {
                players: {
                    $elemMatch: {
                        shareId: share.shareId,
                        name: username || { $nin: [share.username, ...dummyNames] }
                    }
                }
            },
            { projection: { _id: 1 } }
        );

        return !!game;
    }

    /**
     * The players of the given published snapshots: [{ shareId, username, latest, games }], one for
     * each snapshot and player: games are those they played with it, [{ id, startedAt }], and latest is
     * when the last of them started.
     */
    async findSharePlayers(shareIds) {
        this.indexSharePlays();
        const used = { 'players.shareId': { $in: shareIds } };
        const rows = await this.games
            .aggregate([
                { $match: used },
                { $unwind: '$players' },
                { $match: { ...used, 'players.name': { $nin: dummyNames } } },
                {
                    $group: {
                        _id: { shareId: '$players.shareId', username: '$players.name' },
                        latest: { $max: '$startedAt' },
                        games: { $push: { id: '$_id', startedAt: '$startedAt' } }
                    }
                }
            ])
            .toArray();

        return rows.map(({ _id, latest, games }) => ({ ..._id, latest, games }));
    }

    // As AshesDeckService.indexCopies: few games have a shareId
    indexSharePlays() {
        if (!this.sharePlaysIndexed) {
            this.sharePlaysIndexed = true;
            this.games.createIndex({ 'players.shareId': 1 }, { sparse: true }).catch((err) => {
                this.sharePlaysIndexed = false;
                logger.error('Unable to index games with published decks', err);
            });
        }
    }

    getAllGames(from, to) {
        return this.games
            .find()
            .toArray()
            .then((games) => {
                return games.filter((game) => {
                    const start = new Date(game.startedAt);
                    return start >= from && start < to;
                });
            })
            .catch((err) => {
                logger.error('Unable to get all games from', from, 'to', to, err);
                throw new Error('Unable to get all games');
            });
    }

    getTaggedGames(tag, options) {
        const findSpec = {
            label: { $exists: true, $ne: null }
        };
        if (tag !== '') {
            findSpec.label = tag;
        }
        if (options.months && options.months > 0) {
            const fromDate = dayjs().subtract(options.months, 'months');
            findSpec.startedAt = { $gt: fromDate.toDate() };
        }
        return this.findGamesForList(findSpec).catch((err) => {
            logger.error('Unable to get all games tagged ', tag, err);
            throw new Error('Unable to get tagged games');
        });
    }

    // The games of these pairings that someone won, the first to finish first (LeagueSync)
    findPairingGames(pairingIds) {
        this.indexGames();
        return this.games
            .find(
                {
                    'pairing.id': { $in: pairingIds },
                    finishedAt: { $ne: null },
                    winner: { $ne: null },
                    winReason: { $ne: 'Agreement' }
                },
                {
                    sort: { finishedAt: 1 },
                    projection: {
                        gameId: 1,
                        finishedAt: 1,
                        'players.name': 1,
                        'players.deck': 1,
                        'players.wounds': 1,
                        winner: 1,
                        'pairing.id': 1
                    }
                }
            )
            .toArray();
    }

    // Makes a game that was started without a pairing a match's. False if it has one already.
    async linkPairing(gameId, pairing) {
        const { modifiedCount } = await this.games.updateOne(
            { gameId, 'pairing.id': null },
            { $set: { pairing } }
        );

        return modifiedCount > 0;
    }

    // A league's games that someone won, for its page (server/leagueSeasons.js)
    findLeagueGames(label, from, to) {
        this.indexGames();
        return this.games
            .find(
                {
                    label: label,
                    startedAt: { $gte: from, $lt: to },
                    finishedAt: { $ne: null },
                    winner: { $ne: null },
                    winReason: { $ne: 'Agreement' },
                    solo: { $ne: true }
                },
                {
                    projection: {
                        _id: 0,
                        gameId: 1,
                        name: 1,
                        startedAt: 1,
                        finishedAt: 1,
                        'players.name': 1,
                        'players.deck': 1,
                        winner: 1,
                        winReason: 1,
                        saveReplay: 1,
                        'decks.player': 1,
                        'pairing.id': 1
                    }
                }
            )
            .toArray();
    }

    getTagReport(tag, options) {
        const findSpec = {
            label: tag
        };
        findSpec.winner = { $exists: true };
        findSpec.winReason = { $ne: 'Agreement' };

        // season currently used only for PHX
        if (options.season === 2) {
            // from date
            const fromDate = new Date('2023-11-23');
            findSpec.startedAt = { $gt: fromDate };
        }
        if (options.season === 1) {
            // from date
            const toDate = new Date('2023-11-23');
            findSpec.startedAt = { $lt: toDate };
        }

        // ignore FFL games before 23 relaunch
        if (tag === 'FFL') {
            const fromDate = new Date('2023-01-01');
            findSpec.startedAt = { $gt: fromDate };
        }

        // return only those from paired matchups
        if (options.pairings) {
            findSpec.pairing = { $ne: null };
        }

        // limit date by latest x months
        if (options.months) {
            if (options.months && options.months > 0) {
                const fromDate = dayjs().subtract(options.months, 'months');
                findSpec.startedAt = { $gt: fromDate.toDate() };
            }
        }

        return this.games
            .find(findSpec, {
                sort: {
                    finishedAt: -1
                },
                projection: forLists
            })
            .toArray()
            .then((results) => {
                const output = results.reduce((agg, game) => {
                    game.players.forEach((p) => {
                        let player = agg.find((pl) => pl.name === p.name);
                        if (player) {
                            player.count += 1;
                        } else {
                            player = { name: p.name, count: 1, wins: 0 };
                            agg.push(player);
                        }

                        if (player.name === game.winner) {
                            player.wins += 1;
                        }
                    });
                    return agg;
                }, []);
                return output.sort((a, b) => (a.wins > b.wins ? -1 : 1));
            })
            .catch((err) => {
                logger.error('Unable to get TAG REPORT ', tag, err);
                throw new Error('Unable to get tag report');
            });
    }

    getGameById(id) {
        this.indexGames();
        const findSpec = {
            gameId: id
        };
        return this.games.findOne(findSpec).catch((err) => {
            logger.error('Unable to get game: ', id, err);
            throw new Error('Unable to get game');
        });
    }

    async findByUserName(username, options = {}) {
        this.indexGames();
        const findSpec = {
            'players.name': username,
            gameType: { $ne: 'beginner' },
            solo: { $ne: true }
        };
        if (!options.includeNonWins) {
            findSpec.winner = { $exists: true };
            findSpec.winReason = { $ne: 'Agreement' };
        }
        if (options.months && options.months > 0) {
            const fromDate = dayjs().subtract(options.months, 'months');
            findSpec.startedAt = { $gt: fromDate.toDate() };
        }
        if (!options.solo) {
            findSpec.solo = { $ne: true };
        }
        if (options.gameType) {
            if (options.gameType === 'solo') {
                findSpec.solo = true;
            } else {
                findSpec.gameType = options.gameType;
            }
        }
        if (options.hasReplay) {
            findSpec.saveReplay = true;
        }

        return this.findGamesForList(findSpec).then(async (games) => {
            // Make sure position zero is always the given username
            for (const game of games) {
                if (game.players && game.players[0] && game.players[1]) {
                    if (game.players[1].name === username) {
                        let opponent = game.players[0];
                        game.players[0] = game.players[1];
                        game.players[1] = opponent;
                    }
                }
            }

            return games;
        });
    }

    async getStatsByUserName(username, mon, gameType) {
        this.indexGames();
        const findSpec = {
            'players.name': username,
            'players.deck': { $ne: null },
            gameType: { $ne: 'beginner' },
            solo: { $ne: true }
        };
        if (mon && mon > 0) {
            const fromDate = dayjs().subtract(mon, 'months');
            findSpec.startedAt = { $gt: fromDate.toDate() };
        }
        if (gameType) {
            if (gameType === 'solo') {
                findSpec.solo = true;
            } else {
                findSpec.gameType = gameType;
            }
        }

        return this.games
            .find(findSpec, {
                sort: {
                    finishedAt: -1
                },
                projection: forLists
            })
            .toArray()
            .then((games) => {
                let pbs = {};
                games.forEach((game) => {
                    if (game.players && game.players[0] && game.players[1]) {
                        // which pb?
                        let phoenixborn =
                            game.players[0].name === username
                                ? game.players[0].deck
                                : game.players[1].deck;

                        // have we got a record?
                        if (!pbs[phoenixborn])
                            pbs[phoenixborn] = { name: phoenixborn, wins: 0, losses: 0 };

                        // increment the record win/loss
                        if (game.winReason && game.winReason !== 'Agreement') {
                            if (game.winner === username) {
                                pbs[phoenixborn].wins++;
                            } else {
                                pbs[phoenixborn].losses++;
                            }
                        }
                    }
                });
                Object.values(pbs).forEach((stat) => {
                    stat.total = stat.wins + stat.losses;
                    stat.winRate = Math.round((stat.wins / stat.total) * 100);
                });
                return pbs;
            });
    }

    async getSurvivalStatsByUserName(username) {
        this.indexGames();
        const findSpec = {
            'players.name': username,
            solo: true,
            gameFormat: 'survival',
            winReason: { $ne: 'Concede' }
        };

        return this.games
            .find(findSpec, {
                sort: {
                    finishedAt: -1
                },
                projection: forLists
            })
            .toArray()
            .then((games) => {
                let aspectRecords = {};
                games.forEach((game) => {
                    if (game.players && game.players[0] && game.players[1]) {
                        // which precon?
                        if (game.players[1].preconId) {
                            let preconId = game.players[1].preconId;
                            if (!aspectRecords[preconId]) {
                                aspectRecords[preconId] = {
                                    deckName: game.players[1].deckName,
                                    scores: [
                                        {
                                            phoenixborn: game.players[0].deck,
                                            deckName: game.players[0].deckName,
                                            date: game.finishedAt,
                                            score: game.players[1].wounds
                                        }
                                    ]
                                };
                            } else {
                                aspectRecords[preconId].scores.push({
                                    phoenixborn: game.players[0].deck,
                                    deckName: game.players[0].deckName,
                                    date: game.finishedAt,
                                    score: game.players[1].wounds
                                });
                            }
                        }
                    }
                });
                return aspectRecords;
            });
    }
}

module.exports = GameService;
