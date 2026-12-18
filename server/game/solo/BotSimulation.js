const logger = require('../../log');
const ActionWindow = require('../gamesteps/main/actionwindow');
const PlayReadySpellAction = require('../BaseActions/PlayReadySpellAction');
const { BoardModel, evaluate } = require('./BotEvaluation');
const { seededRandom } = require('./BotMatchups');

// what a card in hand is worth in a simulated result, as the scorer counts a card played from
// hand (CardPlayed) and a card drawn (drawValue): the hand refills each round
const SimHandValue = 0.25;
// what using a spellboard ability that exhausts its card adds, as the scorer's expiringUse: the
// use is lost if not taken this round, which the board after it cannot show
const ExpiringUse = 1;
// the most prompts answered in a copy of the game while the action resolves
const MaxPrompts = 300;

// for all bots in the process: main-action choices simulated, those where the simulation chose
// otherwise than the scorer, copies built, copies that failed (no matching action, an error),
// copies where the action changed nothing but the costs (left to the scorer), and the time taken
const Totals = {
    decisions: 0,
    changed: 0,
    copies: 0,
    failures: 0,
    unseen: 0,
    ms: 0,
    failureReasons: {}
};

/**
 * Chooses among the bot's main actions by simulation (profile setting simulateMain), not by
 * reading their game actions: each of the scorer's best few is taken in a copy of the game and
 * the board after it has resolved is judged by the evaluation (BotEvaluation), on the scale the
 * scorer uses, so its score stands beside the others.
 *
 * The copy is rebuilt from the game's state as a replay snapshot holds it (ReplayPosition):
 * lasting effects, ability limits used and the event history are lost. What the bot cannot
 * know is resampled for each copy: the opponent's hand is dealt again from its hand and deck
 * together, and both decks are shuffled. The prompts that come up while the action resolves
 * (the bot's targets, the opponent's reactions) are answered by bots playing forkProfile, so a
 * copy never simulates in turn. The game's own Math.random is untouched: each copy runs on its
 * own seeded random numbers.
 *
 * Ready spells are left to the scorer, which values what they will summon over the rounds
 * left; the board after setting one out cannot show that.
 */
class BotSimulation {
    /**
     * @param {Object} player - the bot player
     * @param {Object} settings - the profile's simulateMain: { candidates, samples, forkProfile }
     */
    constructor(player, settings) {
        this.player = player;
        this.candidates = settings.candidates || 4;
        this.samples = settings.samples || 2;
        this.forkProfile = settings.forkProfile || 'default';
        // when the copy is judged: 'action', once the action has resolved; 'turn', at the end
        // of the bot's turn, the rest of it played by the copy's bot (its side action, and
        // reactions to it)
        this.horizon = settings.horizon || 'action';
        this.position = null;
        // what the simulations cost and changed, counted for all bots (BotSimulation.totals)
        this.stats = Totals;
    }

    static get totals() {
        return Totals;
    }

    static settings(player) {
        return (player.profile && player.profile.simulateMain) || null;
    }

    /**
     * Rescores the best main actions of `wanted` (sorted best first, each with its weight)
     * by simulation, and sorts the list again.
     * @param {Object[]} wanted
     * @param {Function} usesMain - whether an action takes the main action
     * @param {Object} scorer - the bot's BotActionScorer, for its weights and ally values
     * @returns {Object[]} the actions worth taking, best first
     */
    rescore(wanted, usesMain, scorer) {
        const chosen = wanted
            .filter((a) => usesMain(a) && !(a instanceof PlayReadySpellAction))
            .slice(0, this.candidates);
        if (chosen.length === 0) {
            return wanted;
        }

        const start = Date.now();
        this.stats.decisions++;
        const state = JSON.parse(
            JSON.stringify(new (gameStateWriter())(this.player.game).getStateForReplay())
        );
        const scores = new Map(chosen.map((a) => [a, []]));
        for (let sample = 0; sample < this.samples; sample++) {
            const seed = this.seed(sample);
            for (const action of chosen) {
                const score = this.simulate(state, action, seed, scorer);
                if (score !== null) {
                    scores.get(action).push(score);
                }
            }
        }

        for (const [action, list] of scores) {
            delete action.scorerWeight;
            if (list.length > 0) {
                action.scorerWeight = action.weight;
                action.weight = list.reduce((sum, s) => sum + s, 0) / list.length;
            }
        }

        this.stats.ms += Date.now() - start;
        const result = wanted.filter((a) => a.weight > 0).sort((a, b) => b.weight - a.weight);
        if ((result[0] || null) !== wanted[0]) {
            this.stats.changed++;
            if (process.env.BOT_SIM_LOG) {
                const show = (a) =>
                    `${a.card.name}/${a.title} scorer ${(a.scorerWeight ?? a.weight).toFixed(2)}` +
                    ` sim ${a.weight.toFixed(2)}`;
                console.log(
                    `simulation, round ${this.player.game.round}: ` + chosen.map(show).join(' | ')
                );
            }
        }

        return result;
    }

    // the same decision gets the same samples, whatever the game's random numbers
    seed(sample) {
        const game = this.player.game;
        return (
            (game.round * 1009 +
                (game.gameLog ? game.gameLog.length : 0) * 31 +
                sample * 7919 +
                this.player.dice.filter((d) => !d.exhausted).length) >>>
            0
        );
    }

    /**
     * The action's score in one copy of the game, or null if it could not be simulated.
     */
    simulate(state, action, seed, scorer) {
        const saved = Math.random;
        const random = seededRandom(seed);
        Math.random = seededRandom(seed + 1);
        try {
            this.stats.copies++;
            const built = this.build(resample(state, this.player.name, random));
            const { game, window } = built;
            const player = built.player;
            const forkAction = findAction(player, action);
            if (!forkAction) {
                this.fail(`no ${action.card.name} action in the copy`);
                return null;
            }

            const weights = { ...scorer.weights(), hand: SimHandValue };
            const beforeModel = BoardModel.fromPlayer(player);
            const unitsBefore = new Set(player.unitsInPlay);
            const expires = expiresUse(forkAction);

            if (!window.takeAction(player, forkAction)) {
                this.fail(`${action.card.name} not taken`);
                return null;
            }

            game.pipeline.continue();
            resolve(game, player, (prompt) => prompt instanceof ActionWindow);
            const resolvedModel = !game.winner && BoardModel.fromPlayer(player);
            if (this.horizon === 'turn' && !game.winner) {
                // a later turn opens a new action window
                resolve(
                    game,
                    player,
                    (prompt) => prompt instanceof ActionWindow && prompt !== window
                );
            }

            if (built.errors.length > 0) {
                this.fail(`${action.card.name}: ${built.errors[0]}`);
                return null;
            }

            if (game.winner) {
                return game.winner === player ? 1000 : -1000;
            }

            const afterModel = BoardModel.fromPlayer(player);
            if (!boardChanged(beforeModel, resolvedModel)) {
                // only the costs show: what it does may come later (Fade Away destroys its unit
                // at the end of the round) or be what the evaluation has no number for, which
                // the scorer reads better
                this.stats.unseen++;
                return null;
            }

            const newUnits = player.unitsInPlay.filter((u) => !unitsBefore.has(u));
            return (
                evaluate(afterModel, weights) -
                evaluate(beforeModel, weights) +
                newUnits.reduce((sum, unit) => sum + scorer.allyAbilityValue(unit), 0) +
                (expires && scorer.summonUses() ? ExpiringUse : 0)
            );
        } catch (error) {
            this.fail(`${action.card && action.card.name}: ${error}`);
            logger.warn(`Bot could not simulate ${action.card && action.card.name}: ${error}`);
            return null;
        } finally {
            Math.random = saved;
        }
    }

    fail(reason) {
        this.stats.failures++;
        const reasons = this.stats.failureReasons;
        reasons[reason] = (reasons[reason] || 0) + 1;
    }

    build(state) {
        if (!this.position) {
            const ReplayPosition = require('./ReplayPosition');
            // the cards' data from the decks the game prepared, which hold all the copy needs
            const cards = new Map();
            for (const p of this.player.game.getPlayers()) {
                for (const zone of DeckZones) {
                    for (const entry of p.deckData[zone] || []) {
                        if (entry.card && entry.card.stub) {
                            cards.set(entry.card.stub, entry.card);
                        }
                    }
                }
            }

            this.position = new ReplayPosition({ cards: [...cards.values()] });
        }

        const game = this.player.game;
        const decks = Object.fromEntries(
            game.getPlayers().map((p) => [p.name, storedDeck(p.deckData)])
        );
        return this.position.build(
            { gameId: `${game.id} simulation` },
            { state },
            {
                profile: this.forkProfile,
                decks
            }
        );
    }
}

// the zones of a deck that hold cards
const DeckZones = ['cards', 'conjurations', 'phoenixborn', 'ultimate', 'behaviour'];

/**
 * A player's deck as a stored deck holds it (card ids and counts), from the deck data the game
 * prepared, which the engine's Deck rewrites to hold the cards' data in place of their ids.
 */
function storedDeck(deckData) {
    const result = { ...deckData };
    for (const zone of DeckZones) {
        if (Array.isArray(deckData[zone])) {
            result[zone] = deckData[zone].map((entry) => ({
                ...entry,
                id: entry.id || (entry.card && (entry.card.stub || entry.card.id))
            }));
        }
    }

    return result;
}

/**
 * A copy of the state with what the bot cannot know dealt again: the opponent's hand from its
 * hand and deck together, and both decks shuffled.
 */
function resample(state, botName, random) {
    const copy = JSON.parse(JSON.stringify(state));
    for (const [name, player] of Object.entries(copy.players)) {
        const piles = player.cardPiles;
        if (name === botName) {
            piles.deck = shuffle(piles.deck || [], random);
            continue;
        }

        const hand = piles.hand || [];
        const pool = shuffle([...hand, ...(piles.deck || [])], random);
        piles.hand = pool.slice(0, hand.length);
        piles.deck = pool.slice(hand.length);
    }

    return copy;
}

function shuffle(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
}

/**
 * The copy's action that matches the live one: the same card (by stub, location and place
 * among the player's cards of that stub there) and the same title.
 */
function findAction(player, action) {
    const card = action.card;
    const place = (owner, c) =>
        cardsAt(owner, c.location)
            .filter((other) => other.id === c.id)
            .indexOf(c);
    const index = place(action.card.controller || player, card);
    return (
        player
            .getAllActions()
            .find(
                (a) =>
                    a.title === action.title &&
                    a.card.id === card.id &&
                    a.card.location === card.location &&
                    place(player, a.card) === index
            ) || null
    );
}

function cardsAt(player, location) {
    switch (location) {
        case 'hand':
            return player.hand;
        case 'spellboard':
            return player.spellboard;
        case 'play area':
            return player.cardsInPlay;
        default:
            return player.phoenixborn ? [player.phoenixborn] : [];
    }
}

/**
 * Has the bots answer the copy's prompts until one waits that `stop` accepts (the bot back in
 * its action window once the action has resolved, or a later turn's window), or the game ends.
 */
function resolve(game, player, stop) {
    const bots = game.getPlayers();
    for (let i = 0; i < MaxPrompts && !game.winner; i++) {
        const prompts = bots.map((bot) => bot.botController.getPromptForBot());
        if (prompts.some((prompt) => prompt && stop(prompt))) {
            return;
        }

        const bot = bots.find((b, n) => prompts[n]);
        if (!bot || !bot.botController.answerPrompt()) {
            return;
        }

        game.pipeline.continue();
    }

    if (!game.winner) {
        throw new Error(`${player.name}'s action did not resolve in ${MaxPrompts} prompts`);
    }
}

/**
 * Whether the board changed beyond what the bot spent: its dice and the card played.
 */
function boardChanged(before, after) {
    const units = (side) =>
        side.units
            .map((u) => `${u.card.uuid}:${u.attack}:${u.life}:${u.damage}:${u.exhausted}`)
            .sort()
            .join(',');
    const side = (s, mine) =>
        [
            s.pbLife,
            units(s),
            [...s.spells].sort().join(','),
            mine ? '' : `${s.hand}:${s.dice}`
        ].join('|');
    return (
        side(before.me, true) !== side(after.me, true) ||
        side(before.opponent, false) !== side(after.opponent, false)
    );
}

function expiresUse(action) {
    return (
        action.card &&
        action.card.location === 'spellboard' &&
        (action.cost || []).some((cost) => cost.isExhaust)
    );
}

// required when first used: the game state writer brings in the engine, which brings in the
// bot's turn policy, which brings in this
function gameStateWriter() {
    return require('../../gamenode/GameStateWriter');
}

BotSimulation.resample = resample;
BotSimulation.storedDeck = storedDeck;

module.exports = BotSimulation;
