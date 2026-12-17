const { CardType } = require('../../constants');
const Die = require('../Die');

// How often the bot makes the choice a player made at the same position in a replay. At each
// turn start the replay holds (begin-turn snapshots), the player's first step of the turn is read
// from the card log, and the bot is asked for its first step at the same position, rebuilt by
// ReplayPosition. A step is described as { kind, card }: kind says what sort of step it is, card
// the card played or used, the die power's magic, or the attack's target.

const StopTags = ['begin-turn', 'prepare', 'end'];

/**
 * The positions a replay offers: each turn start, with the player whose turn it is.
 * @returns {{index: number, round: number, player: string}[]}
 */
function turnStarts(replay) {
    const result = [];
    replay.snapshots.forEach((snapshot, index) => {
        if (snapshot.tag !== 'begin-turn' || !snapshot.state.started) {
            return;
        }

        const players = Object.values(snapshot.state.players);
        const active = players.find((p) => p.activePlayer);
        if (active) {
            result.push({ index, round: snapshot.state.round, player: active.name });
        }
    });
    return result;
}

/**
 * The card log entries made during the turn that starts at the snapshot index, or null when the
 * log does not show it (the round ended with the turn, and the log starts again each round).
 */
function turnLog(replay, index) {
    const start = replay.snapshots[index].state;
    const before = (start.cardLog || []).length;
    let last = null;
    for (let i = index + 1; i < replay.snapshots.length; i++) {
        const snapshot = replay.snapshots[i];
        if (snapshot.state.round !== start.round) {
            break;
        }

        last = snapshot;
        if (StopTags.includes(snapshot.tag)) {
            break;
        }
    }

    if (!last) {
        return null;
    }

    return (last.state.cardLog || []).slice(before);
}

/**
 * The step a card log entry records, or null if it is not a choice of the given player.
 */
function stepOfLogEntry(entry, player) {
    const obj = entry.obj || {};
    const byPlayer = entry.p === player || (obj.type === 'player' && obj.name === player);
    if (!byPlayer) {
        return null;
    }

    switch (entry.type) {
        case 'med':
            return { kind: 'meditate', card: null };
        case 'pass':
            return { kind: 'pass', card: null };
        case 'attack':
            return obj.type === CardType.Phoenixborn
                ? { kind: 'attack-pb', card: null }
                : { kind: 'attack-unit', card: obj.id };
        case 'use':
            if (obj.magic) {
                return { kind: 'die-power', card: obj.magic };
            }

            return { kind: cardUseKind(obj.type), card: obj.id };
        case 'play':
            // a conjuration comes into play through another card (a summon, a unit's ability),
            // never as a choice of its own
            return obj.type === CardType.Conjuration
                ? null
                : { kind: `play:${obj.type}`, card: obj.id };
        default:
            return null;
    }
}

function cardUseKind(type) {
    if (type === CardType.ReadySpell) {
        return 'use:spell';
    }

    if (type === CardType.Phoenixborn) {
        return 'use:phoenixborn';
    }

    return 'use:unit';
}

/**
 * The player's first step in the turn that starts at the snapshot index, or null if the replay
 * does not show it.
 */
function playerStep(replay, index, player) {
    const log = turnLog(replay, index);
    if (!log) {
        return null;
    }

    for (const entry of log) {
        const step = stepOfLogEntry(entry, player);
        if (step) {
            return step;
        }
    }

    // nothing logged: the turn ended without a step the log records
    return null;
}

/**
 * The step a bot turn choice (BotTurnPolicy.chooseTurnStep) makes.
 */
function stepOfBotChoice(choice, player) {
    switch (choice.type) {
        case 'meditate':
            return { kind: 'meditate', card: null };
        case 'end':
            return { kind: player.actions.main ? 'pass' : 'end', card: null };
        case 'attack':
            return choice.target.type === CardType.Phoenixborn
                ? { kind: 'attack-pb', card: null }
                : { kind: 'attack-unit', card: choice.target.id };
        case 'action':
            return stepOfAction(choice.action);
        default:
            return { kind: choice.type, card: null };
    }
}

/**
 * The step a legal action (from getAllActions) would be.
 */
function stepOfAction(action) {
    const card = action.card;
    if (card instanceof Die) {
        return { kind: 'die-power', card: card.magic };
    }

    if (card.location === 'hand') {
        return { kind: `play:${card.type}`, card: card.id };
    }

    if (card.location === 'spellboard') {
        return { kind: 'use:spell', card: card.id };
    }

    return { kind: cardUseKind(card.type), card: card.id };
}

function sameStep(a, b) {
    return a.kind === b.kind && a.card === b.card;
}

/**
 * The bot's view of a rebuilt position: its first step, and the actions it would take, best
 * first (the actions it rates worth their costs), each as a step with its score.
 * @param {Object} position - from ReplayPosition.build
 */
function botView(position) {
    const { player, window } = position;
    const policy = player.botController.turnPolicy;
    const choice = policy.chooseTurnStep(window, new Set());
    const ranked = policy
        .wantedActions(player.getAllActions(), new Set())
        .map((action) => ({ ...stepOfAction(action), weight: action.weight }));
    return { step: stepOfBotChoice(choice, player), ranked };
}

/**
 * Compares the bot's view with the player's step.
 * @returns {{kind: boolean, exact: boolean, rank: number|null}} rank is the player's step's place
 *   among the actions the bot would take (1 is its first), or null when it is not one of them
 */
function compare(view, step) {
    const index = view.ranked.findIndex((r) => sameStep(r, step));
    return {
        kind: view.step.kind === step.kind,
        exact: sameStep(view.step, step),
        rank: index >= 0 ? index + 1 : null
    };
}

/**
 * A step as text, e.g. "play:Ally mist-spirit" or "pass".
 */
function describeStep(step) {
    return step.card ? `${step.kind} ${step.card}` : step.kind;
}

module.exports = {
    turnStarts,
    turnLog,
    stepOfLogEntry,
    playerStep,
    stepOfBotChoice,
    stepOfAction,
    sameStep,
    botView,
    compare,
    describeStep
};
