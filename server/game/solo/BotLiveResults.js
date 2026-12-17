// Reads the games people played against the lobby bot (as AshesGameService stores them), so
// bot profiles can be compared against people: config botProfiles has the lobby choose each
// game's profile at random by weight, and the game's record keeps the profile played.
// GET /api/bot/games returns the rows and the summary.

const BotUsername = 'Bound Soul';

// a game recorded before the bot's profile was: lobby bots then always played default
const Unrecorded = 'default (not recorded)';

/**
 * One row per bot game, or null for a game that is not against the bot.
 * @param {Object} game - a stored game
 */
function botGameRow(game) {
    const players = game.players || [];
    const bot = players.find((p) => p.botProfile || p.name === BotUsername);
    const human = players.find((p) => p !== bot);
    if (!bot || !human) {
        return null;
    }

    let result = null;
    if (game.winner === bot.name) {
        result = 'bot';
    } else if (game.winner === human.name) {
        result = 'human';
    }

    return {
        gameId: game.gameId,
        startedAt: game.startedAt,
        version: game.version || null,
        profile: bot.botProfile || Unrecorded,
        human: human.name,
        botDeck: bot.deckName || bot.deck || null,
        humanDeck: human.deckName || human.deck || null,
        result,
        winReason: game.winReason || null,
        rounds: game.round || null,
        botFirst: game.firstPlayer ? game.firstPlayer === bot.name : null,
        stalls: bot.botStalls || []
    };
}

class Tally {
    constructor() {
        this.games = 0;
        // games with a winner; the rest were left or abandoned
        this.finished = 0;
        this.botWins = 0;
    }

    add(row) {
        this.games++;
        if (row.result) {
            this.finished++;
            this.botWins += row.result === 'bot' ? 1 : 0;
        }
    }

    toJSON() {
        return {
            games: this.games,
            finished: this.finished,
            botWins: this.botWins,
            botWinRate: this.finished ? Math.round((100 * this.botWins) / this.finished) : null
        };
    }
}

function tallyBy(rows, key) {
    const tallies = {};
    for (const row of rows) {
        const name = key(row);
        tallies[name] = tallies[name] || new Tally();
        tallies[name].add(row);
    }

    return Object.fromEntries(Object.entries(tallies).map(([name, t]) => [name, t.toJSON()]));
}

/**
 * The bot's results against people: overall, by profile, by profile and version, by player
 * and by the bot's deck; and the prompts the bot could not answer, with how often.
 * @param {Object[]} rows - from botGameRow
 */
function summarise(rows) {
    const all = new Tally();
    rows.forEach((row) => all.add(row));
    const stalls = {};
    for (const row of rows) {
        for (const stall of row.stalls) {
            stalls[stall] = (stalls[stall] || 0) + 1;
        }
    }

    return {
        overall: all.toJSON(),
        byProfile: tallyBy(rows, (row) => row.profile),
        byProfileAndVersion: tallyBy(rows, (row) => `${row.profile} @ ${row.version || '?'}`),
        byPlayer: tallyBy(rows, (row) => row.human),
        byBotDeck: tallyBy(rows, (row) => row.botDeck || '?'),
        stalls
    };
}

module.exports = { BotUsername, botGameRow, summarise };
