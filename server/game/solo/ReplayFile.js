const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

const { UPDATE, expandReplay } = require('../../replayFormat');

// Reads game replays, as the Matches page exports them: a .ashteki file is a zip holding one
// <gameId>.replay file, the JSON the replay API returns ({ replay }), in either of the formats
// server/replayFormat.js describes; both are read as a list of snapshots. Each snapshot
// is { tag, state }: the game state, with every player's cards visible, saved at each turn
// start, ability, attack and the game's end (see game.saveReplayState). The steps a replay has for
// every other state update are left out, so that its figures compare with those of older replays
// and of bot games, which don't have them.
//
// Player names are replaced by pseudonyms (P01, P02, ...), the same for a player in every
// replay, so a player's games can be grouped (a play style) while nothing read from a replay
// names them. The names and their pseudonyms are kept in a Pseudonyms file beside the replays
// (data/replays/pseudonyms.json, ignored by git), so they stay the same as replays are added.
// Each replay also says which pseudonym went first.

/**
 * Stable pseudonyms for player names, kept in a JSON file ({ name: 'P01', ... }).
 */
class Pseudonyms {
    constructor(file = null) {
        this.file = file;
        this.names = new Map(
            file && fs.existsSync(file) ? Object.entries(JSON.parse(fs.readFileSync(file))) : []
        );
    }

    get(name) {
        if (!this.names.has(name)) {
            this.names.set(name, `P${String(this.names.size + 1).padStart(2, '0')}`);
        }

        return this.names.get(name);
    }

    save() {
        if (this.file) {
            fs.writeFileSync(
                this.file,
                JSON.stringify(Object.fromEntries(this.names), null, 2) + '\n'
            );
        }
    }
}

/**
 * @param {string} file - a .ashteki or .replay file
 * @param {Pseudonyms} [pseudonyms] - shared across replays, so a player keeps one pseudonym
 * @returns {Promise<{gameId: string, name: string, first: string, second: string,
 *   snapshots: Object[]}>} first and second are the players' pseudonyms, by who went first
 */
async function readReplayFile(file, pseudonyms = new Pseudonyms()) {
    let text;
    if (file.endsWith('.ashteki')) {
        const zip = await JSZip.loadAsync(fs.readFileSync(file));
        const entry = Object.values(zip.files).find((f) => f.name.endsWith('.replay'));
        if (!entry) {
            throw new Error(`${file} holds no .replay file`);
        }

        text = await entry.async('string');
    } else {
        text = fs.readFileSync(file, 'utf8');
    }

    return fromJson(JSON.parse(text), pseudonyms);
}

/**
 * The .ashteki and .replay files in a folder, in name order.
 */
function replayFiles(dir) {
    return fs
        .readdirSync(dir)
        .filter((name) => name.endsWith('.ashteki') || name.endsWith('.replay'))
        .sort()
        .map((name) => path.join(dir, name));
}

/**
 * A replay from its JSON, with player names replaced by pseudonyms.
 */
function fromJson(json, pseudonyms = new Pseudonyms()) {
    const raw = expandReplay(json.replay || json, (tag) => tag !== UPDATE);
    if (!Array.isArray(raw) || raw.length === 0) {
        throw new Error('Not a replay: no snapshots');
    }

    const players = Object.values(raw[raw.length - 1].state.players);
    if (players.length !== 2) {
        throw new Error(`Expected 2 players, found ${players.length}`);
    }

    const firstPlayer = players.find((p) => p.firstPlayer) || players[0];
    const ordered = [firstPlayer, ...players.filter((p) => p !== firstPlayer)];
    const names = new Map(ordered.map((p) => [p.name, pseudonyms.get(p.name)]));
    for (const name of spectatorNames(raw)) {
        if (!names.has(name)) {
            names.set(name, pseudonyms.get(name));
        }
    }

    const snapshots = raw.map((s) => ({
        tag: s.tag,
        state: renamePlayers(withoutProfiles(s.state), names)
    }));
    return {
        gameId: raw[0].gameId,
        name: snapshots[0].state.name,
        first: names.get(ordered[0].name),
        second: names.get(ordered[1].name),
        snapshots
    };
}

// a copy of the state with every player name replaced by its pseudonym, wherever it appears
// as a whole value (player keys, chat arguments, card log entries)
/**
 * The state without the players' account details (avatar, settings, games played, rating),
 * which the replay carries but the game does not need.
 */
function withoutProfiles(state) {
    const players = {};
    for (const [name, player] of Object.entries(state.players || {})) {
        // eslint-disable-next-line no-unused-vars
        const { user, avatar, ...rest } = player;
        players[name] = rest;
    }

    return { ...state, players };
}

/**
 * The names of everyone who watched the game: those in any snapshot's spectator list, and those
 * the chat says joined as a spectator.
 */
function spectatorNames(raw) {
    const names = new Set();
    for (const snapshot of raw) {
        for (const spectator of snapshot.state.spectators || []) {
            if (spectator && spectator.name) {
                names.add(spectator.name);
            }
        }

        for (const entry of snapshot.state.messages || []) {
            const message = messageText(entry);
            if (
                Array.isArray(message) &&
                typeof message[0] === 'string' &&
                message[1] === ' has joined the game as a spectator'
            ) {
                names.add(message[0]);
            }
        }
    }

    return names;
}

/**
 * Replaces each name with its pseudonym: wherever it is a whole string (player names, card
 * owners, spectators, message arguments), and as a whole word inside the game's name and the
 * text of chat messages.
 */
function renamePlayers(state, names) {
    let text = JSON.stringify(state);
    for (const [name, pseudonym] of names) {
        text = text.split(JSON.stringify(name)).join(JSON.stringify(pseudonym));
    }

    const renamed = JSON.parse(text);
    const words = [...names.entries()]
        .filter(([name]) => name.trim().length > 0)
        .map(([name, pseudonym]) => [
            new RegExp(`(^|[^\\w])${escapeRegExp(name)}(?![\\w])`, 'gi'),
            pseudonym
        ]);
    const renameText = (value) =>
        words.reduce((t, [pattern, pseudonym]) => t.replace(pattern, `$1${pseudonym}`), value);

    if (typeof renamed.name === 'string') {
        renamed.name = renameText(renamed.name);
    }

    for (const entry of renamed.messages || []) {
        renameFragments(messageText(entry), renameText);
    }

    return renamed;
}

// a chat entry's message: a list of fragments, or one inside an alert
function messageText(entry) {
    const alert = entry.alert || (entry.message && entry.message.alert);
    return alert ? alert.message : entry.message;
}

// the plain text fragments of a chat message, not the cards and players it refers to
function renameFragments(message, renameText) {
    if (!Array.isArray(message)) {
        return;
    }

    message.forEach((fragment, i) => {
        if (typeof fragment === 'string') {
            message[i] = renameText(fragment);
        } else if (Array.isArray(fragment)) {
            renameFragments(fragment, renameText);
        } else if (fragment && Array.isArray(fragment.message)) {
            renameFragments(fragment.message, renameText);
        }
    });
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Each player's deck, as a precon deck holds it (so BotGameRunner can play it), with the
 * first five the player chose marked ff, as precons mark theirs.
 * @returns {Object.<string, Object>} decks by pseudonym
 */
function decks(replay) {
    const start = replay.snapshots.find((s) => s.state.started) || replay.snapshots[0];
    const result = {};
    for (const player of Object.values(start.state.players)) {
        const piles = player.cardPiles;
        const firstFive = countIds(
            (player.firstFive && player.firstFive.length > 0 ? player.firstFive : piles.hand) || []
        );
        const cards = countIds([...piles.deck, ...piles.hand, ...(piles.spells || [])]).map(
            (entry) => (firstFive.some((ff) => ff.id === entry.id) ? { ...entry, ff: true } : entry)
        );
        result[player.name] = {
            name: `${player.phoenixborn.name} (${player.name} in ${replay.gameId})`,
            phoenixborn: [{ id: player.phoenixborn.id, count: 1 }],
            cards,
            conjurations: countIds(piles.archives),
            dicepool: countBy((player.dice || []).map((d) => d.magic)).map(([magic, count]) => ({
                magic,
                count
            }))
        };
    }

    return result;
}

function countIds(cards) {
    return countBy(cards.map((c) => c.id)).map(([id, count]) => ({ id, count }));
}

function countBy(items) {
    const counts = new Map();
    for (const item of items) {
        counts.set(item, (counts.get(item) || 0) + 1);
    }

    return [...counts.entries()];
}

/**
 * The pseudonym of the player who won, from the chat, or null.
 */
function winner(replay) {
    const last = replay.snapshots[replay.snapshots.length - 1].state;
    for (const entry of [...(last.messages || [])].reverse()) {
        const text = JSON.stringify(entry.message);
        if (text.includes('won the game')) {
            const player = [replay.first, replay.second].find((p) =>
                text.includes(JSON.stringify(p))
            );
            if (player) {
                return player;
            }
        }
    }

    return null;
}

module.exports = { Pseudonyms, readReplayFile, replayFiles, fromJson, decks, winner };
