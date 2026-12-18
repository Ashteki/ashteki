const { printedCannotBlock } = require('./BotControllerHarm');

// The damage threat to the bot's phoenixborn (the pbThreat profile setting): what the
// opponent's next attack on it is expected to cost, read from the board model, so an action
// that changes it is scored by that too. A blocker put out (a Blood Puppet summoned onto the
// bot's own battlefield as a chump blocker), an opposing attacker killed or exhausted, and a
// unit of the bot's that dies all change the threat.
//
// The attack assumed is the worst the opponent can make: every ready opposing unit with
// attack attacks the phoenixborn. The bot blocks as its defence would, biggest attacker first:
// with a unit that survives the fight if it has one (the least valuable such unit), otherwise
// with its least valuable unit worth less than the damage it stops (a chump block), otherwise
// not at all. The cost is the life the unblocked damage takes, valued as the evaluation values
// life (everything, and LethalMargin more, when it is lethal), and the blockers that die.

// what a lethal threat costs on top of all the phoenixborn's life
const LethalMargin = 10;
// the share of next round's swing counted when the bot goes first next round, so can act on it
// (put out a blocker, remove an attacker) before it comes
const BotFirstShare = 0.5;

/**
 * The threat to the bot's phoenixborn that matters most, of two: the opponent's attack this
 * round, with the units ready now (only while it can still act this round), and the swing at
 * the top of next round, after recovery: every unit ready again (but those an effect keeps
 * exhausted, such as Star Prison's) and wounds recovered by each unit's recover. Many games are
 * won by that swing, from the player who goes first next round: the one who went second this
 * round. When that is the bot, a share of it counts (BotFirstShare).
 * @param {Object} model - a BoardModel, with its timing
 * @returns {{damage, lethal, lost, cost, when: 'now'|'next round'}}
 */
function roundThreat(model, scale) {
    const timing = model.timing || {};
    const now =
        timing.opponentActsThisRound === false
            ? null
            : { ...threat(model.me, model.opponent, scale), when: 'now' };
    const swing = threat(recovered(model.me), recovered(model.opponent), scale);
    const share = timing.opponentFirstNextRound === false ? BotFirstShare : 1;
    const next = { ...swing, cost: swing.cost * share, when: 'next round' };
    return now && now.cost >= next.cost ? now : next;
}

// a side as it will be at the top of next round
function recovered(side) {
    return {
        ...side,
        units: side.units.map((unit) => ({
            ...unit,
            exhausted: keptExhausted(unit),
            damage: Math.max(0, unit.damage - recoverOf(unit))
        }))
    };
}

function keptExhausted(unit) {
    const card = unit.card;
    return !!(card && typeof card.anyEffect === 'function' && card.anyEffect('exhausted'));
}

function recoverOf(unit) {
    const recover = unit.card && unit.card.recover;
    return typeof recover === 'number' ? recover : 0;
}

/**
 * The threat to `side`'s phoenixborn from `enemy`'s ready units.
 * @param {Object} side - a BoardModel side, the one attacked
 * @param {Object} enemy - the other side
 * @param {Object} scale - { lifeValue, unitValue(unit model) } from the evaluation
 * @returns {{damage: number, lethal: boolean, lost: number, cost: number}}
 */
function threat(side, enemy, scale) {
    const attackers = enemy.units
        .filter((u) => alive(u) && !u.exhausted && u.attack > 0 && canAttack(u))
        .sort((a, b) => b.attack - a.attack);
    const free = side.units.filter((u) => alive(u) && !u.exhausted && canBlock(u));
    let damage = 0;
    let lost = 0;
    for (const attacker of attackers) {
        const fits = free.filter((b) => mayBlock(b, attacker));
        const survivors = fits
            .filter((b) => lifeLeft(b) > attacker.attack)
            .sort((a, b) => scale.unitValue(a) - scale.unitValue(b));
        let blocker = survivors[0];
        if (!blocker) {
            const stops =
                scale.lifeValue(side.pbLife - damage) -
                scale.lifeValue(Math.max(0, side.pbLife - damage - attacker.attack));
            blocker = fits
                .filter((b) => scale.unitValue(b) < stops)
                .sort((a, b) => scale.unitValue(a) - scale.unitValue(b))[0];
            if (blocker) {
                lost += Math.max(0, scale.unitValue(blocker));
            }
        }

        if (blocker) {
            free.splice(free.indexOf(blocker), 1);
        } else {
            damage += attacker.attack;
        }
    }

    const lethal = damage >= side.pbLife && damage > 0;
    const lifeLost = lethal
        ? scale.lifeValue(side.pbLife) + LethalMargin
        : scale.lifeValue(side.pbLife) - scale.lifeValue(side.pbLife - damage);
    return { damage, lethal, lost, cost: lifeLost + lost };
}

function alive(unit) {
    return unit.damage < unit.life;
}

function lifeLeft(unit) {
    return unit.life - unit.damage;
}

function canAttack(unit) {
    const card = unit.card;
    return (
        !card || typeof card.checkRestrictions !== 'function' || card.checkRestrictions('attack')
    );
}

// whether a unit can block at all: its own cannot-block effects (out of play, those it prints)
function canBlock(unit) {
    const card = unit.card;
    if (!card || typeof card.checkRestrictions !== 'function') {
        return true;
    }

    return card.location === 'play area'
        ? card.checkRestrictions('block')
        : !printedCannotBlock(card);
}

// whether this attacker lets this unit block it
function mayBlock(blocker, attacker) {
    const card = attacker.card;
    return !(card && card.anyEffect && card.anyEffect('preventBlock', { card: blocker.card }));
}

module.exports = { threat, roundThreat, recovered, LethalMargin, BotFirstShare };
