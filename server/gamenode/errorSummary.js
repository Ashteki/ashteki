// the log's last lines are those that lead to the error
const LOG_LINES = 100;

const names = (cards) => (cards || []).map((card) => card?.name || '?').join(', ');

function describeCard(card) {
    const tokens = Object.entries(card.tokens || {})
        .filter(([, count]) => count)
        .map(([type, count]) => `${type} ${count}`);
    const details = [
        ...(card.facedown ? ['facedown'] : []),
        ...tokens,
        ...(card.upgrades || []).map((upgrade) => `+${upgrade.name}`),
        ...(card.dieUpgrades || []).map((die) => `+${die.magic} ${die.level}`)
    ];
    return details.length ? `${card.name} (${details.join(', ')})` : card.name;
}

const describeCards = (cards) => (cards || []).map(describeCard).join(', ');

const describeDice = (dice) =>
    (dice || [])
        .map((die) => `${die.magic} ${die.level}${die.exhausted ? ' (exhausted)' : ''}`)
        .join(', ');

// The steps the game is in, outermost first
function describeSteps(game) {
    const steps = [];
    let pipeline = game.pipeline;
    while (pipeline?.pipeline?.length > 0) {
        const step = pipeline.pipeline[0];
        steps.push(step.constructor.name);
        pipeline = step.pipeline;
    }
    return steps.join(' > ');
}

function describePlayer(player) {
    return {
        phoenixborn: player.phoenixborn ? describeCard(player.phoenixborn) : 'none',
        prompt: [player.promptState?.promptTitle, player.promptState?.menuTitle]
            .filter((title) => typeof title === 'string' && title)
            .join(': '),
        hand: names(player.hand),
        inPlay: describeCards(player.cardsInPlay?.filter((card) => card !== player.phoenixborn)),
        spellboard: describeCards(player.spellboard),
        // a Chimera's or Dragonborn's aspects still to come
        threatZone: describeCards(player.threatCards),
        dice: describeDice(player.dice),
        deckSize: player.deck?.length,
        discard: names(player.discard)
    };
}

/**
 * The state of a game for an error report. Sentry cuts off objects more than three deep, so
 * everything is text, at most one level down.
 * @param {import("../game/game")} game
 */
function errorSummary(game) {
    const summary = {
        game: {
            id: game.id,
            round: game.round,
            phase: game.currentPhase,
            activePlayer: game.activePlayer?.name,
            opponent:
                (game.isBot && 'bot') ||
                (game.isChimera && 'chimera') ||
                (game.isDragonborn && 'dragonborn') ||
                'player',
            manualMode: !!game.manualMode,
            steps: describeSteps(game)
        }
    };

    for (const player of game.getPlayers()) {
        // the prefix keeps a player called "game" or "log" from replacing those
        summary[`player ${player.name}`] = describePlayer(player);
    }

    summary.log = game.getPlainTextLog().split('\n').slice(-LOG_LINES).join('\n');
    return summary;
}

module.exports = errorSummary;
