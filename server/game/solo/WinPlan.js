const { BattlefieldTypes } = require('../../constants');

// How a game in a replay was won: where the damage to the loser's phoenixborn came from, read
// from the chat log of the replay's last snapshot. The game logs each hit as "<card> receives N
// damage" without its source, so a hit is put down to the nearest action logged before it:
// - battlefield: an attack being resolved or blocked, a guard, or a unit's ability used during
//   an attack (such as Cinder Spirit's)
// - burn: a card played (Final Cry, Molten Gold), or a card or die used outside an attack (Frost
//   Bite, Fire Archer, a phoenixborn ability such as Jessa Na Ni's)
// - fatigue: the prepare phase's fatigue damage, for a card its owner could not draw
// - self: a card its own player played or used (Odette Diamondcrest's ability); not part of
//   any plan
// - unknown: nothing found before it in the same turn

const Plans = ['battlefield', 'burn', 'fatigue'];
// the share of the damage a plan must deal for the win to be put down to it alone
const SinglePlanShare = 0.75;
// the share a plan must deal to be named in a mixed win
const MixedPlanShare = 0.25;
// how many lines before a hit to look for its source
const LookBack = 12;

/**
 * A chat message as text, cards and players in square brackets.
 */
function messageText(message) {
    if (message === null || message === undefined) {
        return '';
    }

    if (typeof message !== 'object') {
        return String(message);
    }

    if (Array.isArray(message)) {
        return message.map(messageText).join('');
    }

    if (message.alert) {
        return messageText(message.alert.message);
    }

    if (message.message !== undefined) {
        return messageText(message.message);
    }

    if (message.name || message.label) {
        return `[${message.label || message.name}]`;
    }

    return Object.values(message).map(messageText).join('');
}

/**
 * Where the damage to each phoenixborn came from.
 * @param {Object} replay - from ReplayFile (players as pseudonyms)
 * @param {Map<string, Object>} cardsByName - card data by card name, to tell units from spells
 * @returns {Object} by pseudonym: { battlefield, burn, fatigue, self, unknown, sources: { card:
 *   n } } (sources: the cards that dealt the burn damage), and unresolved: in a mirror match,
 *   damage to the phoenixborn both have that could not be put down to either
 */
function phoenixbornDamage(replay, cardsByName) {
    const state = replay.snapshots[replay.snapshots.length - 1].state;
    const players = Object.values(state.players);
    // phoenixborn name -> the players with it: two in a mirror match
    const owners = new Map();
    const damage = {};
    for (const player of players) {
        if (player.phoenixborn) {
            const name = player.phoenixborn.name;
            owners.set(name, [...(owners.get(name) || []), player.name]);
        }

        damage[player.name] = {
            battlefield: 0,
            burn: 0,
            fatigue: 0,
            self: 0,
            unknown: 0,
            sources: {}
        };
    }

    const opponent = (name) => players.map((p) => p.name).find((n) => n !== name);
    // in a mirror match, the player whose phoenixborn took a hit: the defender in an attack, the
    // opponent of whoever dealt burn, and for fatigue the one with no cards left
    const ownerOf = (pbName, { plan, actor }, attacker) => {
        const candidates = owners.get(pbName);
        if (candidates.length === 1) {
            return candidates[0];
        }

        if (plan === 'battlefield' && attacker) {
            return opponent(attacker);
        }

        if (plan === 'burn' && actor && candidates.includes(actor)) {
            return opponent(actor);
        }

        if (plan === 'fatigue') {
            const empty = players.filter((p) => ((p.cardPiles || {}).deck || []).length === 0);
            return empty.length === 1 ? empty[0].name : null;
        }

        return null;
    };

    const lines = (state.messages || []).map((entry) => messageText(entry.message));
    let inAttack = false;
    let attacker = null;
    let unresolved = 0;
    lines.forEach((line, i) => {
        const attack = line.match(/^\[([^\]]+)\] attacks \[/);
        if (/^Turn \d+/.test(line)) {
            inAttack = false;
            attacker = null;
        } else if (attack) {
            inAttack = true;
            attacker = attack[1];
        }

        const fatigue = line.match(/^\[([^\]]+)\] receives (\d+) fatigue damage/);
        if (fatigue && owners.has(fatigue[1])) {
            const owner = ownerOf(fatigue[1], { plan: 'fatigue' }, attacker);
            if (owner) {
                damage[owner].fatigue += Number(fatigue[2]);
            } else {
                unresolved += Number(fatigue[2]);
            }

            return;
        }

        const hit = line.match(/^\[([^\]]+)\] receives (\d+) damage/);
        if (hit && owners.has(hit[1])) {
            const found = hitSource(lines, i, inAttack, cardsByName);
            const owner = ownerOf(hit[1], found, attacker);
            const amount = Number(hit[2]);
            if (!owner) {
                unresolved += amount;
                return;
            }

            const target = damage[owner];
            const plan = found.plan === 'burn' && found.actor === owner ? 'self' : found.plan;
            target[plan] += amount;
            if (plan === 'burn') {
                target.sources[found.source] = (target.sources[found.source] || 0) + amount;
            }
        }
    });

    // damage to a phoenixborn both players have that could not be put down to either
    damage.unresolved = unresolved;
    return damage;
}

function hitSource(lines, index, inAttack, cardsByName) {
    for (let j = index - 1; j >= Math.max(0, index - LookBack); j--) {
        const line = lines[j];
        if (
            /> Resolving attack from|will be unblocked|will block|to guard/.test(line) ||
            /^\[[^\]]+\] attacks \[/.test(line)
        ) {
            return { plan: 'battlefield' };
        }

        const action = line.match(/\[([^\]]+)\] (plays|uses) \[([^\]]+)\]/);
        if (action) {
            const [, actor, verb, name] = action;
            const card = cardsByName.get(name);
            if (verb === 'uses' && inAttack && card && BattlefieldTypes.includes(card.type)) {
                return { plan: 'battlefield' };
            }

            return { plan: 'burn', source: name, actor };
        }

        if (/^Turn \d+/.test(line)) {
            break;
        }
    }

    return { plan: inAttack ? 'battlefield' : 'unknown' };
}

/**
 * The plan a share of damage shows: one plan when it dealt SinglePlanShare of the damage (not
 * counting what the phoenixborn's own player dealt it), otherwise 'mixed' with those that dealt
 * at least MixedPlanShare.
 * @returns {{plan: string, parts: string[]}}
 */
function planOf(damage) {
    const total = Plans.reduce((sum, plan) => sum + damage[plan], 0) + damage.unknown;
    if (total === 0) {
        return { plan: 'none', parts: [] };
    }

    const main = Plans.find((plan) => damage[plan] / total >= SinglePlanShare);
    if (main) {
        return { plan: main, parts: [main] };
    }

    const parts = Plans.filter((plan) => damage[plan] / total >= MixedPlanShare);
    return { plan: 'mixed', parts };
}

/**
 * How the replay's game was won.
 * @param {Object} replay - from ReplayFile
 * @param {string} winnerName - the winner's pseudonym (ReplayFile winner)
 * @param {Map<string, Object>} cardsByName - card data by name
 * @param {Map<string, Object>} cardsById - card data by stub, for the phoenixborn's life
 * @returns {Object} winner, loser, their phoenixborn, round, how it ended (destroyed, concede or
 *   unfinished), the loser's damage and life, the damage by source and the plan
 */
function winPlan(replay, winnerName, cardsByName, cardsById) {
    const state = replay.snapshots[replay.snapshots.length - 1].state;
    const players = Object.values(state.players);
    const loser = players.find((p) => p.name !== winnerName);
    const winner = players.find((p) => p.name === winnerName);
    const damage = phoenixbornDamage(replay, cardsByName)[loser.name];
    const pb = loser.phoenixborn || {};
    const life = (cardsById.get(pb.id) || {}).life;
    const tokens = (pb.tokens && pb.tokens.damage) || 0;
    const conceded = (state.messages || []).some((entry) =>
        / concedes$/.test(messageText(entry.message))
    );
    return {
        winner: winnerName,
        winnerPhoenixborn: winner && winner.phoenixborn && winner.phoenixborn.name,
        loser: loser.name,
        loserPhoenixborn: pb.name,
        round: state.round,
        ended: life && tokens >= life ? 'destroyed' : conceded ? 'concede' : 'unfinished',
        damageTaken: tokens,
        life,
        damage,
        ...planOf(damage)
    };
}

module.exports = { messageText, phoenixbornDamage, planOf, winPlan, Plans };
