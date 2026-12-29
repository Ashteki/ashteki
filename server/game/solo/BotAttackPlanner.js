const DefenceRules = require('../DefenceRules');
const { attacksFirst, damageDealt, fight, remainingLife, unitValue } = require('./BotCombat');
const BotDeathTriggers = require('./BotDeathTriggers');
const BotLeavingUnits = require('./BotLeavingUnits');
const BotTurnCopy = require('./BotTurnCopy');
const { evaluationScale, lifeValue, Weights } = require('./BotEvaluation');

/**
 * Scores the attacks the bot could make and picks the best, or none. An attack's score weighs
 * the damage it should deal to the opponent's phoenixborn against the value of the units won
 * and lost, assuming the opponent defends as players do: blocking when the fight is worth it,
 * and chump blocking with any unit worth less than the damage it stops.
 *
 * Killing a unit also scores what it would add to the bot's next phoenixborn attack, so the
 * bot clears a chump blocker this turn to make the big swing next turn.
 */
class BotAttackPlanner {
    /**
     * @param {Object} player - the attacking bot
     * @param {Object} [weights]
     * @param {number} [weights.pbDamage] - what one damage to the phoenixborn is worth, in unit
     *   value (attack + life left)
     * @param {number} [weights.nextTurn] - the share of next turn's extra damage counted now
     * @param {number} [weights.unitAbility] - what each ability adds to a unit's value
     * @param {boolean} [weights.pbDamageByLife] - value phoenixborn damage by the life points
     *   it takes, as the board evaluation does (BotEvaluation lifeValue), so attacks are on one
     *   scale with the actions: the last points of life are worth the most
     * @param {boolean} [weights.blockCost] - the defender blocks a phoenixborn attack only when
     *   the block gains more than it costs, counting the damage a surviving blocker takes and
     *   its exhaustion (BotEvaluation exhaustedUnit), and that cost counts for the attack
     * @param {boolean|string} [weights.attackerExhaustion] - count what attacking costs the
     *   bot's own units that survive it, as the board evaluation would: the damage a blocker or
     *   the unit attacked deals back, and the share of the rest of its value an exhausted unit
     *   gives up; and in a unit attack, the same cost to a target that survives. With 'blocks',
     *   an attacker's exhaustion counts only while the opponent has a ready unit that could
     *   attack (so it could have blocked), and a target's while the opponent has not passed its
     *   main action: after a pass the bot can end the round by passing too, so exhausting a
     *   unit then gains nothing. The damage always counts
     * @param {boolean} [weights.lethalGuard] - rule out an attack that leaves the bot's
     *   phoenixborn open to a lethal attack on the opponent's next turn (exposesLethal), unless
     *   the attack itself wins the game
     * @param {boolean} [weights.groupTactics] - count the attack Group Tactics gives the units
     *   in a phoenixborn attack of 3 or more (each Raptor Hatchling 0 + 2), so a unit with no
     *   attack but Group Tactics may join one; the opponent's too, in exposesLethal
     */
    constructor(player, weights = {}) {
        this.player = player;
        this.pbDamageWeight = weights.pbDamage || 1;
        this.nextTurnWeight = weights.nextTurn || 0.5;
        this.unitAbilityWeight = weights.unitAbility || 0;
        this.pbDamageByLife = !!weights.pbDamageByLife;
        this.blockCost = !!weights.blockCost;
        this.attackerExhaustion = weights.attackerExhaustion || false;
        this.lethalGuard = !!weights.lethalGuard;
        this.groupTacticsOn = !!weights.groupTactics;
        this.rules = new DefenceRules();
        // with the deathTriggers profile setting: what units dying in an attack gives the bot
        this.triggers = BotDeathTriggers.forPlayer(player);
    }

    // the planner with the weights a bot's profile sets
    static forProfile(player, profile = player.profile) {
        return new BotAttackPlanner(player, {
            pbDamage: profile.pbDamageWeight,
            pbDamageByLife: profile.pbDamageByLife,
            blockCost: profile.blockCost,
            attackerExhaustion: profile.attackerExhaustion,
            lethalGuard: profile.lethalGuard,
            groupTactics: profile.groupTactics,
            unitAbility: profile.unitAbilityValue
        });
    }

    /**
     * @returns {{type: 'attack', target: Object, attackers: Object[], score: number}|null}
     */
    chooseAttack() {
        // a unit with no attack can still add to a phoenixborn attack through Group Tactics
        const attackers = this.player.unitsInPlay.filter(
            (u) => u.canAttack() && (u.attack > 0 || this.groupTactics(u) > 0)
        );
        if (attackers.length === 0) {
            return null;
        }

        // unit attacks first, so they win ties: they make the phoenixborn guard or lose a unit
        const options = this.guardLethal([
            ...this.unitAttacks(attackers.filter((u) => u.attack > 0)),
            ...this.pbAttacks(attackers)
        ]);
        const best = options.sort((a, b) => b.score - a.score)[0];
        return best && best.score > 0 ? best : null;
    }

    /**
     * With lethalGuard: the options, less those that expose the bot's phoenixborn to a lethal
     * attack (an attack that wins the game is kept).
     */
    guardLethal(options) {
        if (!this.lethalGuard) {
            return options;
        }

        return options.filter((option) => option.lethal || !this.exposesLethal(option));
    }

    /**
     * Whether an attack leaves the bot's phoenixborn open to a lethal attack on the opponent's
     * turn, which always follows one in which the bot attacks: the opponent's ready units, less
     * those the attack is expected to destroy, could deal its life left against the bot's ready
     * units that did not attack, each blocking one of the biggest attackers it can block, when
     * against all of its ready units they could not. Dice powers, spells and abilities that
     * would add damage or clear blockers are not counted.
     * @param {{attackers: Object[], kills: Object[]}} option
     */
    exposesLethal(option) {
        const pb = this.player.phoenixborn;
        if (!pb) {
            return false;
        }

        const life = remainingLife(pb);
        const kills = option.kills || [];
        const threats = this.withGroupTactics(
            this.opponent.unitsInPlay.filter(
                (u) =>
                    !u.exhausted && (u.attack > 0 || this.groupTactics(u) > 0) && !kills.includes(u)
            )
        ).filter((u) => u.attack > 0);
        if (threats.length === 0) {
            return false;
        }

        const ready = this.player.unitsInPlay.filter((u) => !u.exhausted && !this.isCopy(u));
        const left = ready.filter((u) => !option.attackers.includes(u));
        return (
            this.unblockedDamage(threats, left) >= life &&
            this.unblockedDamage(threats, ready) < life
        );
    }

    // the damage attackers deal a phoenixborn when each blocker blocks one of the biggest
    // attackers it can, as a defender facing a lethal attack would
    unblockedDamage(attackers, blockers) {
        const free = [...blockers];
        let damage = 0;
        for (const attacker of [...attackers].sort((a, b) => b.attack - a.attack)) {
            const blocker = free.find((b) => this.rules.blockTest(b, attacker));
            if (blocker) {
                free.splice(free.indexOf(blocker), 1);
            } else {
                damage += attacker.attack;
            }
        }

        return damage;
    }

    /**
     * The best free unit attack, or null: one attacker that kills the unit it attacks and
     * comes out of the fight unharmed (the unit is exhausted, deals it no damage, or the
     * phoenixborn guards it), so the attack costs the bot no dice and no unit. With 'survives'
     * the attacker may take damage, if it survives.
     * @param {boolean|string} mode - true or 'survives'
     * @returns {{type: 'attack', target: Object, attackers: Object[], score: number}|null}
     */
    chooseFreeAttack(mode = true) {
        const attackers = this.player.unitsInPlay.filter((u) => u.canAttack() && u.attack > 0);
        const free = this.unitAttacks(attackers).filter((option) => {
            const attacker = option.attackers[0];
            const target = option.target;
            const outcome = fight(attacker, target, !target.exhausted);
            if (!outcome.defenderDies || outcome.attackerDies || option.score <= 0) {
                return false;
            }

            return (
                mode === 'survives' ||
                target.exhausted ||
                damageDealt(target, attacker) === 0 ||
                this.pbGuards(attacker, target, outcome)
            );
        });
        return this.guardLethal(free).sort((a, b) => b.score - a.score)[0] || null;
    }

    // with turnCopies: a copy gone at the end of the turn, which costs nothing to lose or
    // exhaust, and is not there to block
    isCopy(unit) {
        return BotTurnCopy.on(this.player) && BotTurnCopy.isCopy(unit);
    }

    value(unit) {
        if (this.isCopy(unit)) {
            return 0;
        }

        return unitValue(unit, this.unitAbilityWeight);
    }

    // with groupTactics: the attack a unit's Group Tactics adds in an attack of 3 or more
    groupTactics(unit) {
        return this.groupTacticsOn ? groupTactics(unit) : 0;
    }

    withGroupTactics(attackers) {
        return this.groupTacticsOn ? withGroupTactics(attackers) : attackers;
    }

    get opponent() {
        return this.player.opponent;
    }

    blockers() {
        return this.opponent.unitsInPlay.filter((u) => !u.exhausted);
    }

    pbAttacks(attackers) {
        const pb = this.opponent.phoenixborn;
        const blockers = this.blockers();
        // every set of attackers, up to 6 of them (64 sets), the biggest as they could attack
        const potential = (u) => u.attack + this.groupTactics(u);
        const pool = [...attackers].sort((a, b) => potential(b) - potential(a)).slice(0, 6);
        const options = [];
        for (let mask = 1; mask < 1 << pool.length; mask++) {
            const chosen = pool.filter((_, i) => mask & (1 << i));
            const fighting = this.withGroupTactics(chosen);
            if (fighting.some((u) => u.attack <= 0)) {
                // a unit that would attack with no attack only exhausts itself
                continue;
            }

            const result = this.simulatePbAttack(fighting, blockers);
            const damage = Math.min(result.damage, remainingLife(pb));
            const lethal = result.damage >= remainingLife(pb);
            const score =
                (lethal ? 1000 : 0) +
                this.pbDamageValue(damage) +
                result.killed +
                result.harmed -
                result.lost -
                result.spent +
                this.clearingValue(result.killedUnits) +
                this.deathValue(result.killedUnits, damage);
            options.push({
                type: 'attack',
                target: pb,
                attackers: chosen,
                score,
                lethal,
                kills: result.killedUnits
            });
        }

        return options;
    }

    /**
     * How the defender is expected to block a phoenixborn attack: the biggest attackers first,
     * each with the blocker that does best against it, if the fight is worth it or the blocker
     * is worth less than the damage it stops.
     */
    simulatePbAttack(attackers, blockers) {
        const free = [...blockers];
        const result = { damage: 0, killed: 0, harmed: 0, lost: 0, spent: 0, killedUnits: [] };
        for (const attacker of [...attackers].sort((a, b) => b.attack - a.attack)) {
            if (this.blockCost) {
                this.simulateCostedBlock(attacker, free, result);
                continue;
            }

            const options = free
                .filter((b) => this.rules.blockTest(b, attacker))
                .map((b) => ({ blocker: b, fight: fight(attacker, b) }))
                .filter(
                    ({ blocker, fight }) =>
                        !fight.defenderDies ||
                        fight.attackerDies ||
                        this.value(blocker) < attacker.attack
                );
            if (options.length === 0) {
                result.damage += attacker.attack;
                result.spent += this.attackerCost(attacker, null);
                continue;
            }

            // the blocker that survives, then the one that trades, then the cheapest chump
            const rank = ({ blocker, fight }) =>
                (!fight.defenderDies ? 2000 : 0) +
                (fight.attackerDies ? 1000 : 0) -
                this.value(blocker);
            const { blocker, fight: outcome } = options.sort((a, b) => rank(b) - rank(a))[0];
            free.splice(free.indexOf(blocker), 1);
            if (outcome.attackerDies) {
                result.lost += this.value(attacker);
            } else {
                result.spent += this.attackerCost(attacker, blocker);
            }

            if (outcome.defenderDies) {
                result.killed += this.value(blocker);
                result.killedUnits.push(blocker);
            }
        }

        return result;
    }

    /**
     * With blockCost: the defender blocks this attacker with the blocker that gains it the most,
     * if any gains more than it costs, as players let an attack through rather than exhaust a
     * unit to stop a little damage.
     */
    simulateCostedBlock(attacker, free, result) {
        const lethal = result.damage + attacker.attack >= remainingLife(this.opponent.phoenixborn);
        const stopped = this.pbDamageValue(attacker.attack, result.damage) + (lethal ? 1000 : 0);
        const best = free
            .filter((b) => this.rules.blockTest(b, attacker))
            .map((blocker) => {
                const outcome = fight(attacker, blocker);
                const cost = this.blockCostOf(attacker, blocker, outcome);
                const won = outcome.attackerDies ? this.value(attacker) : 0;
                return { blocker, outcome, cost, gain: stopped + won - cost };
            })
            .sort((a, b) => b.gain - a.gain)[0];
        if (!best || best.gain <= 0) {
            result.damage += attacker.attack;
            result.spent += this.attackerCost(attacker, null);
            return;
        }

        free.splice(free.indexOf(best.blocker), 1);
        if (best.outcome.attackerDies) {
            result.lost += this.value(attacker);
        } else {
            result.spent += this.attackerCost(attacker, best.blocker);
        }

        if (best.outcome.defenderDies) {
            result.killed += this.value(best.blocker);
            result.killedUnits.push(best.blocker);
        } else {
            result.harmed += best.cost;
        }
    }

    /**
     * What blocking costs the defender, in unit value: the blocker if it dies, otherwise the
     * life it loses and the share of its value an exhausted unit gives up for the round.
     */
    blockCostOf(attacker, blocker, outcome) {
        const value = this.value(blocker);
        if (outcome.defenderDies) {
            return value;
        }

        const taken = damageDealt(attacker, blocker);
        const exhausts = blocker.exhaustsOnCounter ? blocker.exhaustsOnCounter() : true;
        return taken + (exhausts ? (value - taken) * (1 - Weights.exhaustedUnit) : 0);
    }

    /**
     * With attackerExhaustion: what attacking costs an attacker that survives, in unit value:
     * the damage the unit fighting it deals back (none if no unit fights it, or if Quick Strike
     * destroys that unit first), and the share of
     * the value it has left that an exhausted unit gives up for the round.
     * @param {Object|null} defender - the unit that fights it and strikes back, if any
     */
    attackerCost(attacker, defender) {
        if (!this.attackerExhaustion || this.isCopy(attacker)) {
            return 0;
        }

        const struckFirst =
            defender && attacksFirst(attacker) && fight(attacker, defender).defenderDies;
        const taken = defender && !struckFirst ? damageDealt(defender, attacker) : 0;
        if (this.attackerExhaustion === 'blocks' && !this.opponentCanAttack()) {
            return taken;
        }

        return taken + (this.value(attacker) - taken) * (1 - Weights.exhaustedUnit);
    }

    /**
     * Whether the opponent can still attack this round: it has a ready unit that could attack,
     * which an exhausted attacker would have blocked. Having passed its main action does not stop
     * it: the round ends only when both players pass in a row, so after the bot attacks the
     * opponent has another turn.
     */
    opponentCanAttack() {
        return this.opponent.unitsInPlay.some(
            (u) => !u.exhausted && (u.attack > 0 || this.groupTactics(u) > 0)
        );
    }

    unitAttacks(attackers) {
        const targets = this.opponent.unitsInPlay.filter(
            (t) => !t.anyEffect('cannotBeAttackTarget')
        );
        const options = [];
        for (const attacker of attackers) {
            for (const target of targets) {
                options.push({
                    type: 'attack',
                    target,
                    attackers: [attacker],
                    score: this.scoreUnitAttack(attacker, target),
                    kills: this.unitAttackKills(attacker, target)
                });
            }
        }

        return options;
    }

    // the target, if a unit attack is expected to destroy it: not when the phoenixborn guards
    unitAttackKills(attacker, target) {
        const outcome = fight(attacker, target, !target.exhausted);
        return outcome.defenderDies && !this.pbGuards(attacker, target, outcome) ? [target] : [];
    }

    /**
     * A unit attack, if the defender lets it happen or guards with its phoenixborn (as it does
     * for a unit that would die without killing the attacker). Unit guards are not worked out.
     */
    scoreUnitAttack(attacker, target) {
        const outcome = fight(attacker, target, !target.exhausted);
        if (this.isSpent(target)) {
            // it leaves play at the end of the round and can do nothing before then: only what
            // its death triggers counts, and the phoenixborn has no reason to guard it
            return (
                this.deathValue(outcome.defenderDies ? [target] : []) -
                this.attackerCost(attacker, null)
            );
        }

        if (this.pbGuards(attacker, target, outcome)) {
            // a phoenixborn deals no damage back
            return this.pbDamageValue(attacker.attack) - this.attackerCost(attacker, null);
        }

        let score = 0;
        if (outcome.defenderDies) {
            score += this.value(target) + this.clearingValue([target]);
        } else if (this.attackerExhaustion) {
            // a target that counters exhausts, as a blocker does; an exhausted one only takes
            // the damage
            const exhaustionCounts =
                this.attackerExhaustion !== 'blocks' || !this.opponent.passedMain;
            score +=
                target.exhausted || !exhaustionCounts
                    ? damageDealt(attacker, target)
                    : this.blockCostOf(attacker, target, outcome);
        }

        if (outcome.attackerDies) {
            score -= this.value(attacker);
        } else {
            score -= this.attackerCost(attacker, target.exhausted ? null : target);
        }

        return score + this.deathValue(outcome.defenderDies ? [target] : []);
    }

    // with the leavingUnits profile setting: an exhausted unit that leaves play this round
    isSpent(target) {
        return BotLeavingUnits.on(this.player) && BotLeavingUnits.isSpent(target);
    }

    /**
     * Whether the opponent's phoenixborn is expected to guard the unit attacked: as it does for
     * a unit that would die without killing the attacker, if it can guard and survive. A unit
     * that cannot be guarded (Hunter's Mark, Pride) is not.
     */
    pbGuards(attacker, target, outcome) {
        const pb = this.opponent.phoenixborn;
        return (
            outcome.defenderDies &&
            !outcome.attackerDies &&
            !target.anyEffect('cannotBeGuarded') &&
            pb.canGuard(attacker) &&
            remainingLife(pb) > attacker.attack
        );
    }

    /**
     * With the deathTriggers profile setting: what the bot's death triggers (BotDeathTriggers)
     * make of the opposing units an attack kills (Jessa Na Ni's ability), after `pbDamage`
     * dealt to the opponent's phoenixborn. The bot's own attackers dying are not counted: in
     * play-outs from P13's positions (December 2026), counting them had the bot throw its
     * units into attacks for the burn, and it lost 25 positions it won with default, and won 5
     * it lost (z -3.7)
     */
    deathValue(killed, pbDamage = 0) {
        if (!this.triggers || killed.length === 0) {
            return 0;
        }

        return this.triggers.value(
            { opponent: killed },
            remainingLife(this.opponent.phoenixborn) - pbDamage,
            evaluationScale()
        );
    }

    /**
     * What removing these units adds to the bot's phoenixborn attack next turn, discounted.
     */
    clearingValue(removed) {
        if (removed.length === 0) {
            return 0;
        }

        const attackers = this.withGroupTactics(
            this.player.unitsInPlay.filter((u) => u.attack > 0 || this.groupTactics(u) > 0)
        ).filter((u) => u.attack > 0);
        const blockers = this.opponent.unitsInPlay;
        const now = this.simulatePbAttack(attackers, blockers).damage;
        const after = this.simulatePbAttack(
            attackers,
            blockers.filter((b) => !removed.includes(b))
        ).damage;
        return this.pbDamageValue(Math.max(0, after - now), now) * this.nextTurnWeight;
    }

    /**
     * What dealing this much damage to the opponent's phoenixborn is worth, after `already`
     * damage dealt first: by the damage, or with pbDamageByLife by the life points it takes.
     */
    pbDamageValue(damage, already = 0) {
        if (!this.pbDamageByLife) {
            return damage * this.pbDamageWeight;
        }

        const life = remainingLife(this.opponent.phoenixborn) - already;
        if (life <= 0 || damage <= 0) {
            return 0;
        }

        // the points from life down to what is left; lethal damage takes them all
        const left = Math.max(0, life - damage);
        const taken = lifeValue(life) - (left > 0 ? lifeValue(left) : 0);
        return taken * this.pbDamageWeight;
    }
}

// the attack a unit's Group Tactics adds when it attacks with 2 or more others
function groupTactics(unit) {
    return typeof unit.getKeywordValue === 'function' ? unit.getKeywordValue('grouptactics') : 0;
}

/**
 * The units as they would fight in one attack: with 3 or more attackers, each with Group Tactics
 * stands in with that much more attack (the bot always takes it, and so do players). A stand-in
 * reads everything else from its card; the planner keeps the cards themselves in its options.
 */
function withGroupTactics(attackers) {
    if (attackers.length < 3) {
        return attackers;
    }

    return attackers.map((unit) => {
        const bonus = groupTactics(unit);
        if (!bonus) {
            return unit;
        }

        return Object.create(unit, {
            attack: { value: unit.attack + bonus, enumerable: true }
        });
    });
}

BotAttackPlanner.groupTactics = groupTactics;

module.exports = BotAttackPlanner;
