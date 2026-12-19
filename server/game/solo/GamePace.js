// How a game went, round by round, read from its replay snapshots ({ tag, state }, as
// ReplayFile reads them or BotGameRunner's onSnapshot gives them), so games played by people
// and by the bot can be compared on the same figures.

const UnitTypes = ['Ally', 'Conjuration'];

/**
 * Figures for each player and round.
 * @param {Object[]} snapshots
 * @returns {{rounds: number, players: Object.<string, Object[]>}} players by name, each an array
 *   of rounds (index 0 is round 1) of:
 *   diceSpent, played (count by card type), spellUses (ready spell abilities used), diePowers,
 *   meditations, attacks, pbAttacks, attackers, and at the round's end: units, spells
 *   (spellboard cards), spellNames (distinct ready spells), pbDamage (on its own phoenixborn)
 */
function gamePace(snapshots) {
    const started = snapshots.filter((s) => s.state.started && s.state.round >= 1);
    if (started.length === 0) {
        return { rounds: 0, players: {} };
    }

    const rounds = Math.max(...started.map((s) => s.state.round));
    const names = Object.keys(started[0].state.players);
    const ids = new Map(names.map((name) => [started[0].state.players[name].id, name]));
    const players = Object.fromEntries(names.map((name) => [name, []]));

    const totals = Object.fromEntries(names.map((name) => [name, { dice: 0 }]));
    for (let round = 1; round <= rounds; round++) {
        const inRound = started.filter((s) => s.state.round === round);
        if (inRound.length === 0) {
            continue;
        }

        const end = inRound[inRound.length - 1].state;
        // the card log starts again each round, so the round's last snapshot holds all of it
        const log = end.cardLog || [];
        const attacks = inRound
            .filter((s) => s.tag === 'attackers-declared' && s.state.attack)
            .map((s) => s.state.attack);
        for (const name of names) {
            const player = end.players[name];
            const mine = (entry) =>
                entry.p === name ||
                (entry.obj && entry.obj.type === 'player' && entry.obj.name === name);
            const played = {};
            for (const entry of log.filter((e) => e.type === 'play' && mine(e))) {
                played[entry.obj.type] = (played[entry.obj.type] || 0) + 1;
            }

            const uses = log.filter((e) => e.type === 'use' && mine(e));
            const myAttacks = attacks.filter((a) => ids.get(a.attackingPlayer) === name);
            const piles = player.cardPiles;
            const diceSpent = (player.totalDiceSpend || 0) - totals[name].dice;
            totals[name].dice = player.totalDiceSpend || 0;
            players[name].push({
                round,
                diceSpent,
                played,
                spellUses: uses.filter((e) => e.obj && e.obj.type === 'Ready Spell').length,
                diePowers: uses.filter((e) => e.obj && e.obj.magic).length,
                meditations: log.filter((e) => e.type === 'med' && mine(e)).length,
                attacks: myAttacks.length,
                pbAttacks: myAttacks.filter((a) => a.isPBAttack).length,
                attackers: myAttacks.reduce((n, a) => n + (a.battles || []).length, 0),
                units: (piles.cardsInPlay || []).filter((c) => UnitTypes.includes(c.type)).length,
                spells: (piles.spells || []).length,
                spellNames: new Set((piles.spells || []).map((c) => c.id)).size,
                pbDamage: (player.phoenixborn && player.phoenixborn.tokens.damage) || 0
            });
        }
    }

    return { rounds, players };
}

/**
 * Averages over many games: for each round, the mean of each figure over the players still
 * playing that round, and how many player-rounds that is; played is averaged per card type.
 * @param {Object[]} paces - gamePace results
 * @param {number} [maxRound] - rounds after this are left out
 */
function averagePace(paces, maxRound = 6) {
    const byRound = [];
    for (const pace of paces) {
        for (const rounds of Object.values(pace.players)) {
            for (const r of rounds) {
                if (r.round > maxRound) {
                    continue;
                }

                (byRound[r.round - 1] = byRound[r.round - 1] || []).push(r);
            }
        }
    }

    return byRound.map((rows, i) => {
        const mean = (f) => rows.reduce((sum, r) => sum + f(r), 0) / rows.length;
        const types = [...new Set(rows.flatMap((r) => Object.keys(r.played)))];
        return {
            round: i + 1,
            samples: rows.length,
            diceSpent: mean((r) => r.diceSpent),
            played: Object.fromEntries(types.map((t) => [t, mean((r) => r.played[t] || 0)])),
            spellUses: mean((r) => r.spellUses),
            diePowers: mean((r) => r.diePowers),
            meditations: mean((r) => r.meditations),
            attacks: mean((r) => r.attacks),
            pbAttacks: mean((r) => r.pbAttacks),
            attackers: mean((r) => r.attackers),
            units: mean((r) => r.units),
            spells: mean((r) => r.spells),
            spellNames: mean((r) => r.spellNames),
            pbDamage: mean((r) => r.pbDamage)
        };
    });
}

// Battlefield values set by hand, from Ashes Game Story (https://schmendrix.github.io/Ashes-game-story/):
// units that come into play by special means or cost their controller, and alterations, added to
// the value of the unit they are on
const UnitValueOverrides = {
    'reborn-chimera': 3,
    'divinity-mount': 3,
    fallen: 1,
    'raptor-herder': 0.5,
    'raptor-hatchling': 0.5,
    'hand-of-spear': 1,
    'hand-of-shield': 1,
    'luminous-seedling': 2,
    'brilliant-thorn': 2,
    'blood-puppet': -1,
    'weeping-spirit': -1,
    'rubble-spirit': 1,
    'pack-wolf': 0.5,
    'ancestral-army': 1,
    'ancestor-spirit': 1,
    'salamander-monk-spirit': 0.5
};
const AlterationValues = {
    'fade-away': -1,
    playtime: -1,
    spark: 1,
    'ice-buff': 0.5
};

const diceIn = (cost) => Object.values(cost || {}).reduce((sum, n) => sum + n, 0);

/**
 * The battlefield value of each unit, by stub: the dice it takes to put it into play (an ally's
 * play cost; a conjuration's summon cost, the effect cost of the card that summons it), unless
 * UnitValueOverrides sets it; and the value of the alterations in AlterationValues.
 * @param {Object[]} cards - card data
 * @returns {{units: Object.<string, number>, alterations: Object.<string, number>}}
 */
function battlefieldValues(cards) {
    const units = {};
    for (const card of cards) {
        if (card.type === 'Ally') {
            units[card.stub] = diceIn(card.magicCost);
        }
    }

    for (const card of cards) {
        for (const conjuration of card.conjurations || []) {
            if (units[conjuration.stub] === undefined && card.effectMagicCost) {
                units[conjuration.stub] = diceIn(card.effectMagicCost);
            }
        }
    }

    return {
        units: { ...units, ...UnitValueOverrides },
        alterations: { ...AlterationValues }
    };
}

function readyDice(player) {
    return (player.dice || []).filter(
        (d) => (d.location || 'dicepool') === 'dicepool' && !d.exhausted
    ).length;
}

function boardValue(player, values) {
    return (player.cardPiles.cardsInPlay || [])
        .filter((c) => UnitTypes.includes(c.type))
        .reduce(
            (sum, c) =>
                sum +
                (values.units[c.id] || 0) +
                (c.upgrades || []).reduce((n, u) => n + (values.alterations[u.id] || 0), 0),
            0
        );
}

/**
 * What each turn exchanged: from a turn start to the next turn start in the same round (the
 * round's last turn to the next round's first snapshot, or the game's last), the change in the turn player's lead in ready dice (its ready dice less
 * the opponent's) and on the battlefield (battlefieldValues, its units less the opponent's), and
 * the ready dice it spent.
 * @param {Object[]} snapshots
 * @param {Object} values - battlefieldValues
 * @returns {{round: number, player: string, diceDiff: number, boardDiff: number, spent: number}[]}
 */
function turnExchanges(snapshots, values) {
    const result = [];
    const lead = (state, name) => {
        const players = Object.values(state.players);
        const me = state.players[name];
        const other = players.find((p) => p.name !== name);
        return {
            dice: readyDice(me) - (other ? readyDice(other) : 0),
            board: boardValue(me, values) - (other ? boardValue(other, values) : 0),
            ready: readyDice(me)
        };
    };

    snapshots.forEach((snapshot, index) => {
        const start = snapshot.state;
        if (snapshot.tag !== 'begin-turn' || !start.started) {
            return;
        }

        const active = Object.values(start.players).find((p) => p.activePlayer);
        if (!active) {
            return;
        }

        let end = null;
        let nextRound = null;
        for (let i = index + 1; i < snapshots.length; i++) {
            if (snapshots[i].state.round !== start.round) {
                nextRound = snapshots[i].state;
                break;
            }

            end = snapshots[i].state;
            if (snapshots[i].tag === 'begin-turn') {
                nextRound = null;
                break;
            }
        }

        const before = lead(start, active.name);
        let after;
        if (nextRound) {
            // the round's last turn: the board at the next round's start, and since recovery has
            // readied the dice by then, the dice each player spent since the turn start
            after = lead(nextRound, active.name);
            const spent = (name) =>
                (nextRound.players[name].totalDiceSpend || 0) -
                (start.players[name].totalDiceSpend || 0);
            const other = Object.keys(start.players).find((name) => name !== active.name);
            after.ready = before.ready - spent(active.name);
            after.dice = before.dice - spent(active.name) + (other ? spent(other) : 0);
        } else if (end) {
            after = lead(end, active.name);
        } else {
            return;
        }

        result.push({
            round: start.round,
            player: active.name,
            diceDiff: after.dice - before.dice,
            boardDiff: after.board - before.board,
            spent: before.ready - after.ready
        });
    });
    return result;
}

/**
 * Averages over turns (turnExchanges rows): the mean change in dice and board lead, the board
 * gained per die of lead given up, the share of bad exchanges (dice lead lost, board lead not
 * gained: two dice spent on a unit the opponent stops with one die is one net die for nothing;
 * two for two is an even trade), and the share of free gains (one lead gained, neither lost:
 * mostly attacks that kill units).
 */
function exchangeSummary(turns) {
    const n = turns.length;
    const mean = (f) => (n ? turns.reduce((sum, t) => sum + f(t), 0) / n : 0);
    const share = (f) => (n ? turns.filter(f).length / n : 0);
    const diceDiff = mean((t) => t.diceDiff);
    const boardDiff = mean((t) => t.boardDiff);
    return {
        turns: n,
        diceDiff,
        boardDiff,
        boardPerDie: diceDiff < 0 ? boardDiff / -diceDiff : null,
        badExchange: share((t) => t.diceDiff < 0 && t.boardDiff <= 0),
        freeGain: share(
            (t) => t.diceDiff >= 0 && t.boardDiff >= 0 && (t.diceDiff > 0 || t.boardDiff > 0)
        )
    };
}

module.exports = {
    gamePace,
    averagePace,
    battlefieldValues,
    turnExchanges,
    exchangeSummary
};
