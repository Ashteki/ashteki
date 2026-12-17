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

module.exports = { gamePace, averagePace };
