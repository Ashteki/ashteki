const BotThreat = require('./BotThreat');
const { lifeValue } = require('./BotEvaluation');

// How games end, read from replay snapshots ({ tag, state }, from ReplayFile or BotGameRunner's
// onSnapshot): how often the winner's swing at the top of a round kills the loser before the
// loser can act in that round, and whether the threat model (BotThreat) saw it coming at the
// loser's last turn of the round before, when it could still put up units or remove some.
//
// Units are read with their printed attack, life and recover from the card data (a snapshot
// holds only card ids and tokens), so alterations and other effects are left out.

const UnitTypes = ['Ally', 'Conjuration'];

/**
 * @param {Object[]} snapshots - one game's, in order
 * @param {Map<string, Object>|Object} cards - card data by id (stub)
 * @returns {Object|null} null when the game has no winner. Otherwise { winner, loser,
 *   finalRound, topSwing (the loser died in the final round before its first turn of it),
 *   lastChance (the loser's last turn of the round before: { round, threat }), and
 *   predictions: each player's last turn of each round, with the threat of the opponent's
 *   swing next round and whether it went first then }
 */
function swingCount(snapshots, cards) {
    const card = (id) => (cards instanceof Map ? cards.get(id) : cards[id]);
    const turns = snapshots.filter((s) => s.tag === 'begin-turn' && s.state.round >= 1);
    const last = snapshots[snapshots.length - 1];
    if (!last || turns.length === 0) {
        return null;
    }

    const names = Object.keys(last.state.players);
    const lifeLeft = (state, name) => pbLife(state.players[name], card);
    const dead = names.filter((name) => lifeLeft(last.state, name) <= 0);
    if (dead.length !== 1) {
        return null;
    }

    const loser = dead[0];
    const winner = names.find((name) => name !== loser);
    const finalRound = last.state.round;
    const active = (s) => names.find((name) => s.state.players[name].activePlayer);
    const loserTurnsInFinal = turns.filter(
        (s) => s.state.round === finalRound && active(s) === loser
    );
    const finalFirst = turns.find((s) => s.state.round === finalRound);
    const winnerFirst = !!finalFirst && finalFirst.state.players[winner].firstPlayer;
    const topSwing = winnerFirst && loserTurnsInFinal.length === 0;

    // each player's last turn of each round, and the threat of the other's swing next round
    const predictions = [];
    const rounds = [...new Set(turns.map((s) => s.state.round))];
    for (const round of rounds) {
        for (const name of names) {
            const mine = turns.filter((s) => s.state.round === round && active(s) === name);
            if (mine.length === 0) {
                continue;
            }

            const at = mine[mine.length - 1].state;
            const other = names.find((n) => n !== name);
            const threat = swingThreat(at, name, other, card);
            predictions.push({
                player: name,
                round,
                // this round's second player goes first next round
                opponentFirstNext: !!at.players[name].firstPlayer,
                threat,
                diedNextRound: name === loser && round === finalRound - 1,
                diedToSwing: name === loser && round === finalRound - 1 && topSwing
            });
        }
    }

    const lastChance = predictions.find((p) => p.player === loser && p.round === finalRound - 1);
    return {
        winner,
        loser,
        finalRound,
        topSwing,
        lastChance: lastChance || null,
        predictions
    };
}

// the threat of `other`'s swing at the top of next round to `name`'s phoenixborn
function swingThreat(state, name, other, card) {
    const side = sideOf(state.players[name], card);
    const enemy = sideOf(state.players[other], card);
    const scale = {
        lifeValue,
        unitValue: (u) => Math.max(0, u.attack + u.life - u.damage)
    };
    return BotThreat.threat(BotThreat.recovered(side), BotThreat.recovered(enemy), scale);
}

function sideOf(player, card) {
    const units = (player.cardPiles.cardsInPlay || [])
        .filter((c) => UnitTypes.includes(c.type))
        .map((c) => {
            const data = card(c.id) || {};
            return {
                attack: numeric(data.attack),
                life: numeric(data.life),
                damage: (c.tokens && c.tokens.damage) || 0,
                exhausted: !!(c.tokens && c.tokens.exhaustion),
                // recovered() reads card.recover; the snapshot's card has none
                card: { recover: numeric(data.recover) }
            };
        });
    return { pbLife: pbLife(player, card), units };
}

function pbLife(player, card) {
    const pb = player.phoenixborn;
    if (!pb) {
        return 0;
    }

    const data = card(pb.id) || {};
    return numeric(data.life) - ((pb.tokens && pb.tokens.damage) || 0);
}

function numeric(value) {
    return typeof value === 'number' ? value : 0;
}

/**
 * Totals over many games: how many ended in a top-of-round swing, how many of those the threat
 * model saw as lethal at the loser's last chance, and how well a predicted lethal swing (when
 * the opponent went first next round) foretold a death.
 */
function summarise(results) {
    const games = results.filter(Boolean);
    const swings = games.filter((g) => g.topSwing);
    const foreseen = swings.filter((g) => g.lastChance && g.lastChance.threat.lethal);
    const exposed = games.flatMap((g) =>
        g.predictions.filter((p) => p.opponentFirstNext && p.threat.lethal)
    );
    const meanDamage = (list) =>
        list.length === 0
            ? 0
            : list.reduce((sum, g) => sum + g.lastChance.threat.damage, 0) / list.length;
    return {
        games: games.length,
        topSwings: swings.length,
        foreseen: foreseen.length,
        swingPredictedDamage: meanDamage(swings.filter((g) => g.lastChance)),
        lethalExposures: exposed.length,
        exposuresDied: exposed.filter((p) => p.diedToSwing).length,
        byRound: countBy(swings.map((g) => g.finalRound))
    };
}

function countBy(values) {
    const counts = {};
    for (const value of values) {
        counts[value] = (counts[value] || 0) + 1;
    }

    return counts;
}

module.exports = { swingCount, summarise };
