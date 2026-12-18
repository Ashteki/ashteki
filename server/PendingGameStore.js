const logger = require('./log');
const PendingGame = require('./pendinggame');
const PendingPlayer = require('./models/PendingPlayer');

// Games that have not started live only in the lobby's memory. When the lobby shuts down
// (a deploy) it saves them here, and the next lobby restores each one when one of its
// players comes back.
const KEY = 'lobby:pendinggames';
const TTL_SECONDS = 10 * 60;

// the game's own settings, copied as they are
const SETTINGS = [
    'id',
    'name',
    'label',
    'newGameType',
    'solo',
    'soloLevel',
    'soloStage',
    'addedThreat',
    'gameFormat',
    'gameType',
    'gamePrivate',
    'password',
    'allowSpectators',
    'muteSpectators',
    'saveReplay',
    'showHand',
    'openHands',
    'swap',
    'rematch',
    'league',
    'pairing',
    'useGameTimeLimit',
    'gameTimeLimit',
    'clockType'
];

// the parts of a deck that hold card data, which the lobby links again from its card list
const DECK_CARD_LISTS = ['cards', 'conjurations', 'phoenixborn', 'ultimate', 'behaviour'];

function saveDeck(deck) {
    if (!deck) {
        return undefined;
    }

    const saved = Object.assign({}, deck);
    for (const list of DECK_CARD_LISTS) {
        if (Array.isArray(deck[list])) {
            saved[list] = deck[list].map((entry) => {
                // eslint-disable-next-line no-unused-vars
                const { card, ...rest } = entry;
                return rest;
            });
        }
    }

    return saved;
}

function restoreDeck(deck, cards) {
    if (!deck) {
        return undefined;
    }

    for (const list of DECK_CARD_LISTS) {
        for (const entry of deck[list] || []) {
            entry.card = cards[entry.id];
        }
    }

    return deck;
}

class PendingGameStore {
    /**
     * @param {object} client a redis (v3) client
     */
    constructor(client) {
        this.client = client;
    }

    static toSaved(game) {
        const saved = {};
        for (const setting of SETTINGS) {
            saved[setting] = game[setting];
        }

        saved.createdAt = game.createdAt;
        saved.owner = game.owner.username;
        saved.players = Object.values(game.players).map((player) => ({
            name: player.name,
            owner: !!player.owner,
            dummy: !!player.isDummy,
            deck: saveDeck(player.deck),
            botProfile: player.botProfile,
            wins: player.wins
        }));

        return saved;
    }

    /**
     * @param {object} saved a game from toSaved
     * @param {Object.<string, import('./models/User')>} users the users named in it, by name
     * @param {object} cards the card data, by id
     * @returns {PendingGame} the game, its people marked disconnected until they come back
     */
    static fromSaved(saved, users, cards) {
        const game = new PendingGame(users[saved.owner], {
            newGameType: saved.newGameType
        });

        for (const setting of SETTINGS) {
            game[setting] = saved[setting];
        }

        game.createdAt = new Date(saved.createdAt);

        for (const savedPlayer of saved.players) {
            const user = users[savedPlayer.name];
            const player = new PendingPlayer(0, savedPlayer.name, savedPlayer.owner, user);
            if (!savedPlayer.dummy) {
                player.id = undefined;
                player.disconnected = true;
            }

            player.deck = restoreDeck(savedPlayer.deck, cards);
            if (savedPlayer.botProfile) {
                player.botProfile = savedPlayer.botProfile;
            }

            if (savedPlayer.wins !== undefined) {
                player.wins = savedPlayer.wins;
            }

            game.players[player.name] = player;
        }

        game.addMessage('The lobby restarted. Your game has been kept for you.');

        return game;
    }

    /**
     * Saves the games that have not started, replacing any saved before.
     * @param {PendingGame[]} games
     * @returns {Promise<number>} how many were saved
     */
    save(games) {
        const saved = games.filter((game) => !game.started).map(PendingGameStore.toSaved);

        return new Promise((resolve, reject) => {
            const done = (err) => (err ? reject(err) : resolve(saved.length));
            if (saved.length === 0) {
                this.client.del(KEY, done);
            } else {
                this.client.set(KEY, JSON.stringify(saved), 'EX', TTL_SECONDS, done);
            }
        });
    }

    /**
     * @returns {Promise<object[]>} the saved games, or none
     */
    load() {
        return new Promise((resolve) => {
            this.client.get(KEY, (err, value) => {
                if (err || !value) {
                    if (err) {
                        logger.error('Could not read the saved pending games', err);
                    }

                    resolve([]);
                    return;
                }

                try {
                    resolve(JSON.parse(value));
                } catch (parseErr) {
                    logger.error('Could not parse the saved pending games', parseErr);
                    resolve([]);
                }
            });
        });
    }
}

PendingGameStore.KEY = KEY;

module.exports = PendingGameStore;
