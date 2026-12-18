const ActionWindow = require('../gamesteps/main/actionwindow');
const BotGameRunner = require('./BotGameRunner');
const { decks } = require('./ReplayFile');

// the piles of a snapshot's player (cardPiles) that are placed card by card, named as the
// engine names them; archives too, for a deck whose conjurations are among its cards (as a
// test's deck has them)
const Piles = ['hand', 'discard', 'purged', 'archives'];

/**
 * Rebuilds a replay position in the engine, so the bot can be asked what it would do there.
 *
 * A replay holds the game state at each turn start (and elsewhere), not the moves that led to
 * it, so the position is put together from that state: a new game with both players' decks is
 * played up to the first player's first action window, both players as bots; then every card,
 * token, alteration and die is moved to where the snapshot has it, and the round, the round's
 * first player and the actions left are set. The player whose turn begins is the bot asked.
 *
 * What a snapshot does not hold is lost: lasting effects from abilities (the few that show are
 * counted in `lost`), cards under other cards (such as a mount's rider: purged, and counted in
 * `lost`), ability limits used this round, and the game's event history. Cards the engine's
 * decks cannot supply are counted as `mismatches`.
 */
class ReplayPosition {
    /**
     * @param {Object} options
     * @param {Object[]} options.cards - card data, as CardDataLoader.loadCards returns it
     */
    constructor({ cards }) {
        this.runner = new BotGameRunner({ cards });
    }

    /**
     * @param {Object} replay - from ReplayFile (players as pseudonyms)
     * @param {Object} snapshot - one of its begin-turn snapshots
     * @param {Object} [options]
     * @param {string} [options.profile] - the BotProfile both bots use (default 'default')
     * @param {Object} [options.profiles] - BotProfile names by player name, for a player that
     *   is not to use `profile`
     * @param {Object} [options.decks] - each player's deck by name, as a stored or precon deck
     *   holds it, instead of the decks read from the replay's first snapshot (which a position
     *   from a live game has no replay for)
     * @returns {{game: Object, player: Object, window: Object, mismatches: string[],
     *   lost: string[], errors: Object[]}} player is the engine player whose turn begins, window
     *   its ActionWindow; errors collects the game's errors from here on (see
     *   BotGameRunner.runToEnd)
     */
    build(replay, snapshot, { profile = 'default', profiles = {}, decks: givenDecks } = {}) {
        const state = snapshot.state;
        const names = Object.keys(state.players);
        const activeName = names.find((name) => state.players[name].activePlayer);
        if (!activeName) {
            throw new Error('The snapshot has no active player');
        }

        const replayDecks = givenDecks || decks(replay);
        const { game, errors } = this.runner.createGame(
            `replay ${replay.gameId}`,
            Object.fromEntries(names.map((name) => [name, profiles[name] || profile])),
            null,
            names
        );
        for (const name of names) {
            game.selectDeck(name, this.runner.expandDeck(replayDecks[name]));
        }

        game.gameFirstPlayer = game.getPlayerByName(activeName);
        const window = this.playToFirstWindow(game);
        if (errors.length > 0) {
            throw errors[0];
        }

        const result = { game, window, mismatches: [], lost: [], errors };
        this.arrange(game, state, result);
        game.checkGameState(true);
        result.player = game.getPlayerByName(activeName);
        return result;
    }

    /**
     * Initialises the game and answers the bots' prompts (first five, dice) one at a time until
     * the first player's action window, so no turn is taken.
     */
    playToFirstWindow(game) {
        // answerBotPrompts does nothing while this is set: the prompts are answered here instead
        game.answeringBotPrompts = true;
        game.initialise();
        const bots = game.getPlayers();
        for (let i = 0; i < 200; i++) {
            const bot = bots.find((p) => p.botController.getPromptForBot());
            if (!bot) {
                break;
            }

            const prompt = bot.botController.getPromptForBot();
            if (prompt instanceof ActionWindow) {
                return prompt;
            }

            if (!bot.botController.answerPrompt()) {
                break;
            }

            game.pipeline.continue();
        }

        throw new Error(
            `Did not reach an action window: ${JSON.stringify(BotGameRunner.describeWait(game))}`
        );
    }

    /**
     * Moves the cards and dice to where the snapshot has them, and sets the round and actions.
     */
    arrange(game, state, result) {
        const players = Object.keys(state.players).map((name) => ({
            name,
            snap: state.players[name],
            engine: game.getPlayerByName(name)
        }));
        const pools = new Map(players.map((p) => [p.name, cardPool(p.engine)]));
        const decksInOrder = new Map();
        // a card from this player's own cards if it has one, otherwise from the opponent's
        const take = (stub, name) => {
            for (const owner of [name, ...players.map((p) => p.name).filter((n) => n !== name)]) {
                const pool = pools.get(owner);
                const index = pool.findIndex((card) => card.id === stub);
                if (index >= 0) {
                    return pool.splice(index, 1)[0];
                }
            }

            result.mismatches.push(`${name}: no ${stub}`);
            return null;
        };

        for (const { name, snap, engine } of players) {
            // the first five go back to the deck, so the hand is only what the snapshot has
            for (const card of [...engine.hand]) {
                engine.moveCard(card, 'deck');
            }

            for (const unit of snap.cardPiles.cardsInPlay || []) {
                this.placeInPlay(engine, unit, 'play area', name, take, result);
            }

            for (const spell of snap.cardPiles.spells || []) {
                this.placeInPlay(engine, spell, 'spellboard', name, take, result);
            }

            for (const pile of Piles) {
                // discard and purged put each card on top, so place them bottom first
                for (const entry of [...(snap.cardPiles[pile] || [])].reverse()) {
                    const card = take(entry.id, name);
                    if (card) {
                        move(engine, card, pile);
                    }
                }
            }

            const deck = (snap.cardPiles.deck || [])
                .map((entry) => take(entry.id, name))
                .filter(Boolean);
            for (const card of deck) {
                move(engine, card, 'deck');
            }

            // conjurations not in play stay in archives; other cards are set aside below
            engine.deck = [...deck, ...engine.deck.filter((card) => !deck.includes(card))];
            decksInOrder.set(name, deck);

            const pb = engine.phoenixborn;
            pb.tokens = tokens(snap.phoenixborn.tokens);
            pb.usedGuardThisRound = !!snap.phoenixborn.guarded;
            if (snap.phoenixborn.acquiredEffects && snap.phoenixborn.acquiredEffects.length) {
                result.lost.push(...snap.phoenixborn.acquiredEffects.map((e) => e.name));
            }

            engine.actions = { main: !!snap.actions.main, side: Number(snap.actions.side) || 0 };
            engine.limitedPlayed = snap.limitedPlayed || 0;
        }

        // a card the snapshot has nowhere (a snapshot leaves out cards placed under another,
        // such as a mount's rider) is purged, so the deck is the snapshot's
        for (const { name, engine } of players) {
            const deck = decksInOrder.get(name);
            for (const card of engine.deck.filter((c) => !deck.includes(c))) {
                engine.moveCard(card, 'purged');
                result.lost.push(`${card.id} (not in the snapshot)`);
            }
        }

        this.arrangeDice(players, result);

        const first = players.find((p) => p.snap.firstPlayer);
        if (first) {
            game.roundFirstPlayer = first.engine;
        }

        game.round = state.round;
    }

    /**
     * Puts a unit or spell where the snapshot has it, with its tokens and alterations; its dice
     * come in arrangeDice.
     */
    placeInPlay(engine, entry, location, name, take, result) {
        const card = take(entry.id, name);
        if (!card) {
            return;
        }

        move(engine, card, location, { myControl: card.owner !== engine });
        card.tokens = tokens(entry.tokens);
        if (entry.acquiredEffects && entry.acquiredEffects.length) {
            result.lost.push(...entry.acquiredEffects.map((e) => e.name));
        }

        for (const upgradeEntry of entry.upgrades || []) {
            const upgrade = take(upgradeEntry.id, name);
            if (!upgrade) {
                continue;
            }

            // as AttachAction does
            upgrade.controller.removeCardFromPile(upgrade);
            upgrade.moveTo('play area');
            card.upgrades.push(upgrade);
            upgrade.parent = card;
            upgrade.setDefaultController(card.controller);
            upgrade.tokens = tokens(upgradeEntry.tokens);
        }

        // the snapshot entry, so arrangeDice can find the card its dice go on
        card.replayEntry = entry;
    }

    /**
     * Sets each player's dice pool to the snapshot's (by magic: the engine's dice are new), then
     * attaches the dice that are on cards, taken from the dice no pool needed.
     */
    arrangeDice(players, result) {
        const spare = [];
        for (const { name, snap, engine } of players) {
            const unused = [...engine.dice];
            const pool = [];
            for (const entry of snap.dice || []) {
                const index = unused.findIndex((die) => die.magic === entry.magic);
                if (index < 0) {
                    result.mismatches.push(`${name}: no ${entry.magic} die`);
                    continue;
                }

                const die = unused.splice(index, 1)[0];
                die.level = entry.level;
                die.exhausted = !!entry.exhausted;
                pool.push(die);
            }

            engine.dice = pool;
            spare.push(...unused.map((die) => ({ die, name })));
        }

        for (const { name, engine } of players) {
            // the phoenixborn is among the cards in play too
            const hosts = new Set([
                ...engine.cardsInPlay,
                ...engine.spellboard,
                engine.phoenixborn
            ]);
            for (const host of hosts) {
                const entry = host === engine.phoenixborn ? null : host.replayEntry;
                const dieEntries = entry
                    ? entry.dieUpgrades || []
                    : players.find((p) => p.name === name).snap.phoenixborn.dieUpgrades || [];
                for (const dieEntry of dieEntries) {
                    const index = [
                        spare.findIndex((s) => s.name === name && s.die.magic === dieEntry.magic),
                        spare.findIndex((s) => s.die.magic === dieEntry.magic)
                    ].find((i) => i >= 0);
                    if (index === undefined) {
                        result.mismatches.push(`${name}: no ${dieEntry.magic} die for ${host.id}`);
                        continue;
                    }

                    const { die } = spare.splice(index, 1)[0];
                    die.level = dieEntry.level;
                    die.exhausted = false;
                    die.moveTo('play area');
                    host.dieUpgrades.push(die);
                    die.parent = host;
                }

                delete host.replayEntry;
            }
        }

        for (const { die, name } of spare) {
            result.mismatches.push(`${name}: spare ${die.magic} die`);
        }
    }
}

/**
 * All the player's own cards, wherever they are, except its phoenixborn.
 */
function cardPool(player) {
    return [
        ...player.deck,
        ...player.hand,
        ...player.discard,
        ...player.archives,
        ...(player.purged || []),
        ...player.spellboard,
        ...player.cardsInPlay.flatMap((card) => [card, ...card.upgrades])
    ].filter((card) => card.owner === player);
}

function move(player, card, location, options = {}) {
    if (card.location === location && location !== 'deck') {
        return;
    }

    player.moveCard(card, location, options);
}

// a card's tokens from a snapshot, without the empty ones
function tokens(snapTokens = {}) {
    return Object.fromEntries(
        Object.entries(snapTokens || {}).filter(([, value]) => typeof value === 'number' && value)
    );
}

module.exports = ReplayPosition;
