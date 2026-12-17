const { Level } = require('../../constants');
const AbilityDsl = require('../abilitydsl');
const Dice = require('../dice');
const { blockScore, fight, remainingLife, unitValue } = require('./BotCombat');
const SoloDefenceStrategy = require('./SoloDefenceStrategy');

// the phoenixborn guards a unit only if it keeps at least this much life afterwards
const PbGuardMargin = 5;
// with pbGuardTrades, the phoenixborn guards only units worth at least this (attack + life left),
// keeping its one guard a round for a unit that matters
const PbGuardMinValue = 4;

class BotDefenceStrategy extends SoloDefenceStrategy {
    get smart() {
        return !!(this.player.profile && this.player.profile.smartDefence);
    }

    getBattlesToGuard(attack) {
        return attack.battles.filter((b) => b.target && b.target.owner === attack.defendingPlayer);
    }

    getAvailableDefenders(attack) {
        return this.player.unitsInPlay.filter(
            (u) =>
                u !== attack.target &&
                !attack.getBattleFor(u) &&
                this.availableToBlockOrGuard(u, attack)
        );
    }

    // selector methods
    availableToBlockOrGuard(defender, attack) {
        if (attack.isPBAttack)
            return attack.battles.some((b) => this.defenceRules.blockTest(defender, b.attacker));
        else {
            return attack.battles.some((b) =>
                this.defenceRules.guardTest(defender, b.target, b.attacker)
            );
        }
    }

    allocateBlockers(defenders, battlesToGuard, attack) {
        if (!this.smart) {
            return super.allocateBlockers(defenders, battlesToGuard, attack);
        }

        if (attack.isPBAttack) {
            this.allocatePbBlockers(defenders, battlesToGuard, attack);
        } else {
            this.allocateUnitGuards(defenders, battlesToGuard, attack);
        }
    }

    /**
     * Blocks where the fight is worth it, biggest attackers first; with chumpBlocks, then blocks
     * with any unit worth less than the damage it stops; then, if the damage left would kill the
     * phoenixborn, blocks whatever it can.
     */
    allocatePbBlockers(defenders, battles, attack) {
        const free = [...defenders];
        const open = () =>
            battles
                .filter((b) => b.attacker && !b.guard)
                .sort((a, b) => b.attacker.attack - a.attacker.attack);
        const block = (battle, minScore, worthBlocking = () => true) => {
            // an unseen attacker can be blocked only once every other attacker is
            if (battle.attacker.anyEffect('unseen') && !attack.checkUnseen()) {
                return;
            }

            const best = this.bestDefender(free, battle.attacker, (d) =>
                this.defenceRules.blockTest(d, battle.attacker)
            );
            if (best && best.score > minScore && worthBlocking(best.card, battle.attacker)) {
                attack.setBlockerForAttacker(best.card, battle.attacker);
                free.splice(free.indexOf(best.card), 1);
            }
        };

        // unseen attackers last, so the others are blocked first
        const ordered = () =>
            open().sort((a, b) => a.attacker.anyEffect('unseen') - b.attacker.anyEffect('unseen'));
        ordered().forEach((battle) => block(battle, 0));

        if (this.player.profile.chumpBlocks) {
            ordered().forEach((battle) =>
                block(
                    battle,
                    -Infinity,
                    (blocker, attacker) =>
                        unitValue(blocker, this.player.profile.unitAbilityValue) < attacker.attack
                )
            );
        }

        for (const battle of ordered()) {
            const incoming = open().reduce((sum, b) => sum + b.attacker.attack, 0);
            if (incoming < remainingLife(this.player.phoenixborn)) {
                break;
            }

            block(battle, -Infinity);
        }
    }

    /**
     * Guards a unit (with a unit that can guard) when that comes out better than letting the
     * attacked unit fight.
     */
    allocateUnitGuards(defenders, battles, attack) {
        const free = [...defenders];
        battles
            .filter((b) => b.target && !b.guard)
            .forEach((battle) => {
                const best = this.bestDefender(free, battle.attacker, (d) =>
                    this.defenceRules.guardTest(d, battle.target, battle.attacker)
                );
                const unguarded = blockScore(
                    battle.attacker,
                    battle.target,
                    !battle.target.exhausted
                );
                if (best && best.score > unguarded) {
                    attack.setGuard(best.card, battle);
                    free.splice(free.indexOf(best.card), 1);
                }
            });
    }

    bestDefender(defenders, attacker, canDefend) {
        return defenders
            .filter(canDefend)
            .map((card) => ({ card, score: blockScore(attacker, card) }))
            .sort((a, b) => b.score - a.score)[0];
    }

    makeGuardDecision(decision, attack) {
        if (this.player.isDragonborn) {
            const basicDie = this.player.dice.find((die) => die.level === Level.Basic);
            const rollResult = AbilityDsl.actions
                .rerollDice({ target: basicDie })
                .resolve(basicDie, this.game.getFrameworkContext(this.player));

            this.game.queueSimpleStep(() => {
                const rolledDie = rollResult.event.childEvent.diceCopyAfterRoll[0];
                decision.willGuard = rolledDie.level === Level.Basic;
                decision.die = rolledDie;
            });
        } else if (this.smart) {
            decision.willGuard = this.shouldPbGuard(attack);
        } else {
            const d12Roll = Dice.d12Roll();

            decision.willGuard = d12Roll >= 9;
            decision.textResult = ` (${d12Roll})`;
        }
    }

    /**
     * The phoenixborn guards a unit that would lose its fight, if it can spare the life. With
     * pbGuardTrades it also guards a unit that would trade, but only one worth keeping: its life
     * is a resource, spent to keep units that can still get value.
     */
    shouldPbGuard(attack) {
        const battle = attack.battles[0];
        const pb = this.player.phoenixborn;
        if (!battle.target || !pb.canGuard(battle.attacker)) {
            return false;
        }

        if (remainingLife(pb) - battle.attacker.attack < PbGuardMargin) {
            return false;
        }

        const strikesBack = !battle.target.exhausted;
        if (this.player.profile.pbGuardTrades) {
            return (
                fight(battle.attacker, battle.target, strikesBack).defenderDies &&
                unitValue(battle.target, this.player.profile.unitAbilityValue) >= PbGuardMinValue
            );
        }

        return blockScore(battle.attacker, battle.target, strikesBack) < 0;
    }
}

module.exports = BotDefenceStrategy;
