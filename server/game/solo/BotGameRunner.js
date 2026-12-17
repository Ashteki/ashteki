const Game = require('../game');
const GameStateWriter = require('../../gamenode/GameStateWriter');
const Settings = require('../../settings');

const DeckZones = ['cards', 'conjurations', 'phoenixborn', 'ultimate', 'behaviour'];

/**
 * Plays bot-vs-bot games with no lobby, game node or sockets, for measuring the bot.
 * See server/scripts/botGames.js.
 */
class BotGameRunner {
    /**
     * @param {Object} options
     * @param {Object[]} options.cards - card data, as CardDataLoader.loadCards returns it
     * @param {number} [options.maxRounds] - a game still going after this many rounds is a draw
     * @param {number} [options.maxPrompts] - a game whose bots answer this many prompts is stopped
     */
    constructor({ cards, maxRounds = 30, maxPrompts = 20000 }) {
        this.cards = cards;
        this.cardsByStub = Object.fromEntries(cards.map((card) => [card.stub, card]));
        this.maxRounds = maxRounds;
        this.maxPrompts = maxPrompts;
    }

    /**
     * Turns a stored deck (card ids and counts) into the deck data a game uses, as the lobby does.
     */
    expandDeck(deck) {
        const result = Object.assign({}, deck);
        for (const zone of DeckZones) {
            if (deck[zone]) {
                result[zone] = deck[zone].map((entry) => {
                    const card = this.cardsByStub[entry.id];
                    if (!card) {
                        throw new Error(`Deck ${deck.name} has unknown card ${entry.id}`);
                    }

                    return Object.assign({}, entry, { card });
                });
            }
        }

        result.dicepool = (deck.dicepool || []).map((dice) => Object.assign({}, dice));
        return result;
    }

    /**
     * @param {Object} [profiles] - BotProfile names by player name, e.g. { bot1: 'baseline' };
     *   a bot not named uses the default profile
     * @param {Function} [onSnapshot] - called with { tag, state } wherever a live game saves a
     *   replay snapshot (turn starts, abilities, attacks), the state as a replay holds it
     * @param {string[]} [names] - the two bots' names
     */
    createGame(id, profiles = {}, onSnapshot = null, names = ['bot1', 'bot2']) {
        const user = (username) =>
            Settings.getUserWithDefaultsSet({
                username,
                settings: { optionSettings: { noAttackAlerts: true } }
            });
        const player = (id, username) => ({
            id,
            user: user(username),
            isDummy: true,
            isBot: true,
            botProfile: profiles[username]
        });

        const errors = [];
        const router = {
            gameWon: () => true,
            playerLeft: () => true,
            // copied, as a live game's snapshot is by being sent: the state shares objects
            // (card tokens) with the game, which go on changing
            saveReplayState: (game, tag) =>
                onSnapshot &&
                onSnapshot({
                    tag,
                    state: JSON.parse(JSON.stringify(new GameStateWriter(game).getStateForReplay()))
                }),
            handleError: (game, error) => errors.push(error)
        };

        const game = new Game(
            {
                id,
                name: `bot game ${id}`,
                owner: { username: names[0] },
                solo: true,
                newGameType: 'bot',
                saveReplay: !!onSnapshot,
                players: [player('1', names[0]), player('2', names[1])]
            },
            { router, cardData: this.cards }
        );
        game.started = true;
        return { game, errors };
    }

    /**
     * The game's chat as plain text, one line per message.
     */
    static chatLog(game) {
        const text = (part) => {
            if (part === null || part === undefined) {
                return '';
            }

            if (Array.isArray(part)) {
                return part.map(text).join('');
            }

            if (typeof part === 'object') {
                if (part.message !== undefined) {
                    return text(part.message);
                }

                return part.name || part.label || '';
            }

            return String(part);
        };
        return game.gameChat.messages.map((m) => text(m.message));
    }

    /**
     * The steps the game is waiting in, outermost first, with each player's prompt.
     */
    static describeWait(game) {
        const steps = [];
        let step = game.pipeline.getCurrentStep();
        while (step) {
            steps.push(step.constructor.name);
            step =
                step.pipeline && step.pipeline.length > 0 ? step.pipeline.getCurrentStep() : null;
        }

        const prompts = game
            .getPlayers()
            .map(
                (p) => `${p.name}: ${p.promptState.promptTitle || ''} | ${p.promptState.menuTitle}`
            );
        return { steps, prompts };
    }

    /**
     * Plays one game to its end, or until it stalls or reaches a limit. bot1 plays deck1.
     * @param {Object} [options]
     * @param {'bot1'|'bot2'} [options.firstPlayer] - who goes first; at random if not given
     * @param {Object} [options.profiles] - BotProfile names by player name; see createGame
     * @param {Function} [options.onSnapshot] - receives replay snapshots; see createGame
     * @returns {{outcome: 'won'|'stalled'|'round-limit'|'prompt-limit'|'error', winner: string|null,
     *   firstPlayer: string, rounds: number, prompts: number, stalls: string[], errors: string[],
     *   chat: string[]}}
     */
    playGame(deck1, deck2, id = 'bot-game', options = {}) {
        const { game, errors } = this.createGame(id, options.profiles, options.onSnapshot);
        game.selectDeck('bot1', this.expandDeck(deck1));
        game.selectDeck('bot2', this.expandDeck(deck2));
        // a solo game's human goes first; with two bots there is none, so the runner chooses
        const players = game.getPlayers();
        game.gameFirstPlayer = options.firstPlayer
            ? game.getPlayerByName(options.firstPlayer)
            : players[Math.floor(Math.random() * players.length)];

        let outcome;
        try {
            game.initialise();
            outcome = this.runToEnd(game, errors);
        } catch (error) {
            errors.push(error);
            outcome = 'error';
        }

        return this.result(game, outcome, errors);
    }

    /**
     * Has the bots answer their prompts until the game ends, stalls or reaches a limit.
     * @param {Object} game - a game of two bots, as createGame makes, already initialised
     * @param {Object[]} errors - the errors createGame collects for it
     * @returns {'won'|'stalled'|'round-limit'|'prompt-limit'|'error'}
     */
    runToEnd(game, errors) {
        for (;;) {
            if (game.winner) {
                return 'won';
            } else if (errors.length > 0) {
                return 'error';
            } else if (game.round > this.maxRounds) {
                return 'round-limit';
            } else if (game.botPromptsAnswered >= this.maxPrompts) {
                return 'prompt-limit';
            } else if (game.answerBotPrompts(200) === 'idle' && !game.winner) {
                // nothing waits on a bot, yet the game has not ended
                return 'stalled';
            }
        }
    }

    /**
     * What playGame reports for a game that has stopped with this outcome.
     */
    result(game, outcome, errors) {
        return {
            outcome,
            winner: game.winner ? game.winner.name : null,
            firstPlayer: game.gameFirstPlayer.name,
            rounds: game.round,
            prompts: game.botPromptsAnswered || 0,
            stalls: game.getPlayers().flatMap((p) => p.botController.stalls),
            errors: errors.map((e) => (e && e.stack) || String(e)),
            waitingOn: outcome === 'stalled' ? BotGameRunner.describeWait(game) : null,
            chat: BotGameRunner.chatLog(game)
        };
    }
}

module.exports = BotGameRunner;
