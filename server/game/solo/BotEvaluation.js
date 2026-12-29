const { abilityCount, remainingLife } = require('./BotCombat');
const BotDeathTriggers = require('./BotDeathTriggers');
const BotControllerHarm = require('./BotControllerHarm');
const BotLeavingUnits = require('./BotLeavingUnits');
const BotThreat = require('./BotThreat');

// A rough judgement of the board, for scoring the bot's actions: what one side has, minus what
// the other has. It reads a simple model of the board (BoardModel), so the action scorer can
// apply the changes it predicts an action makes and compare the two.

const Weights = {
    // each card in hand
    hand: 1,
    // each die not yet spent this round: dice come back each round, so holding them is worth
    // little, but enough that a play must do something to be worth its dice
    readyDie: 0.4,
    // each ready spell on the spellboard, beyond what it can summon
    readySpell: 2,
    // the share of its value an exhausted unit keeps this round
    exhaustedUnit: 0.75,
    // one point of phoenixborn life is worth lifeBase + lifeUrgency / n, where n counts that
    // point from the bottom: the last points are worth the most
    lifeBase: 1,
    lifeUrgency: 4,
    // each die it took to put a unit into play (its play cost, or its summon cost), on top of
    // its attack and life: what removing it sets its owner back. Profiles set this
    // (unitDiceValue); 0 leaves it out
    unitDice: 0,
    // each ability a unit has (BotCombat abilityCount). Profiles set this (unitAbilityValue); 0
    // leaves it out
    unitAbility: 0,
    // the rounds over which a unit's harm to its own phoenixborn (BotControllerHarm) is counted
    // against its controller. Profiles set this (controllerHarm); 0 leaves it out
    harmRounds: 0,
    // what a unit that cannot block and has no attack costs its controller, for the place it
    // takes on the battlefield (with controllerHarm)
    idleUnit: 0,
    // the share of the opponent's threat to the bot's phoenixborn (BotThreat: its next attack's
    // expected cost) taken off the evaluation. Profiles set this (pbThreat); 0 leaves it out
    threatShare: 0,
    // what each of the bot's ready dice, up to the opponent's ready dice, adds while the
    // opponent can still act this round: the dice it answers the opponent's plays with, so a
    // play that spends one must be worth more (dice advantage). Its dice beyond the opponent's
    // are spare, and once the opponent has passed, a die kept is lost when the bot passes too.
    // Profiles set this (diceTempo); 0 leaves it out
    diceTempo: 0
};

const Defeat = -1000;

function lifeValue(life) {
    if (life <= 0) {
        return Defeat;
    }

    let value = 0;
    for (let n = 1; n <= life; n++) {
        value += Weights.lifeBase + Weights.lifeUrgency / n;
    }

    return value;
}

function modelUnitValue(unit, weights = Weights) {
    const life = Math.max(0, unit.life - unit.damage);
    if (life <= 0) {
        return 0;
    }

    if (unit.leaving && unit.exhausted) {
        // with leavingUnits: gone at the end of the round, with nothing left to do before then
        return 0;
    }

    if (unit.idle && weights.idleUnit) {
        return -weights.idleUnit;
    }

    return (
        (unit.attack +
            life +
            (unit.dice || 0) * weights.unitDice +
            (unit.abilities || 0) * (weights.unitAbility || 0)) *
        (unit.exhausted ? weights.exhaustedUnit : 1)
    );
}

// conjuration stub -> the dice its summon costs, as found on its owner's cards
const summonCosts = new Map();

/**
 * How many dice it costs to put this unit into play: the dice in an ally's play cost, or in
 * the cost of the summon ability that makes a conjuration (0 if none is found).
 */
function diceCost(card) {
    const magicCost = card.cardData && card.cardData.magicCost;
    if (magicCost && Object.keys(magicCost).length > 0) {
        return Object.values(magicCost).reduce((sum, count) => sum + (count || 0), 0);
    }

    if (!summonCosts.has(card.id)) {
        const cost = findSummonCost(card);
        if (cost === null) {
            // not cached: the summon spell may come into view later
            return 0;
        }

        summonCosts.set(card.id, cost);
    }

    return summonCosts.get(card.id);
}

function findSummonCost(card) {
    const owner = card.owner;
    if (!owner) {
        return null;
    }

    const cards = [...owner.spellboard, ...owner.hand, ...owner.deck, ...owner.discard];
    const context = owner.game.getFrameworkContext(owner);
    for (const source of cards) {
        for (const ability of source.abilities.actions) {
            if (!ability.gameAction.some((ga) => summons(ga, card, context))) {
                continue;
            }

            return (ability.cost || [])
                .filter((cost) => Array.isArray(cost.diceReq))
                .reduce(
                    (sum, cost) =>
                        sum +
                        cost.diceReq.reduce(
                            (n, req) => n + (Array.isArray(req) ? req[0].count : req.count || 0),
                            0
                        ),
                    0
                );
        }
    }

    return null;
}

function summons(gameAction, card, context) {
    if (gameAction.name !== 'summon') {
        return false;
    }

    try {
        return gameAction.propertyFactory(context).conjuration === card.id;
    } catch (error) {
        return false;
    }
}

/**
 * A copy of the parts of the board the evaluation reads, as plain data that can be changed.
 */
class BoardModel {
    /**
     * @param {Object} player - the side the model is judged for
     */
    static fromPlayer(player) {
        // with the controllerHarm profile setting, what units cost their controllers
        const harm = BotControllerHarm.on(player);
        // with the leavingUnits profile setting, which units leave play at the end of the round
        const leaving = BotLeavingUnits.on(player);
        return new BoardModel({
            me: BoardModel.side(player, harm, leaving),
            opponent: player.opponent
                ? BoardModel.side(player.opponent, harm, leaving)
                : BoardModel.emptySide(),
            // with the deathTriggers profile setting, what units dying gives `me`
            triggers: BotDeathTriggers.forPlayer(player),
            timing: BoardModel.timing(player)
        });
    }

    /**
     * When the opponent can attack the bot's phoenixborn (BotThreat): whether it can still act
     * this round, and whether it goes first next round (this round's second player does).
     */
    static timing(player) {
        const opponent = player.opponent;
        if (!opponent) {
            return {};
        }

        return {
            opponentActsThisRound: !opponent.passedMain,
            opponentFirstNextRound: !opponent.firstPlayer
        };
    }

    static side(player, harm = false, leaving = false) {
        return {
            pbLife: player.phoenixborn ? remainingLife(player.phoenixborn) : 0,
            pb: player.phoenixborn || null,
            units: player.unitsInPlay.map((card) => ({
                card,
                attack: card.attack || 0,
                life: card.life || 0,
                damage: card.damage || 0,
                armor: card.armor || 0,
                exhausted: !!card.exhausted,
                dice: diceCost(card),
                abilities: abilityCount(card),
                ...(harm ? BotControllerHarm.unitFields(card) : {}),
                ...(leaving ? { leaving: BotLeavingUnits.leavesAtRoundEnd(card) } : {})
            })),
            hand: player.hand.length,
            dice: player.dice.filter((d) => !d.exhausted).length,
            spells: new Set(player.spellboard.map((c) => c.name)),
            // units the model has destroyed (taken off by a destroy action), for death triggers
            destroyed: []
        };
    }

    static emptySide() {
        return {
            pbLife: 1,
            pb: null,
            units: [],
            hand: 0,
            dice: 0,
            spells: new Set(),
            destroyed: []
        };
    }

    constructor(sides) {
        this.me = sides.me;
        this.opponent = sides.opponent;
        this.triggers = sides.triggers || null;
        this.timing = sides.timing || {};
    }

    clone() {
        const copySide = (side) => ({
            ...side,
            units: side.units.map((u) => ({ ...u })),
            spells: new Set(side.spells),
            destroyed: [...side.destroyed]
        });
        return new BoardModel({
            me: copySide(this.me),
            opponent: copySide(this.opponent),
            triggers: this.triggers,
            timing: this.timing
        });
    }

    /**
     * The side a card is on, and the unit model for it if it is a unit in play.
     */
    find(card) {
        for (const side of [this.me, this.opponent]) {
            if (side.pb && side.pb === card) {
                return { side, pb: true };
            }

            const unit = side.units.find((u) => u.card === card);
            if (unit) {
                return { side, unit };
            }
        }

        return null;
    }
}

/**
 * How good the board is for `model.me`: positive is good.
 */
function evaluate(model, weights = Weights) {
    return (
        sideValue(model.me, weights) -
        sideValue(model.opponent, weights) +
        deathTriggerValue(model, weights) -
        threatCost(model, weights) +
        diceTempoValue(model, weights)
    );
}

/**
 * With diceTempo: the dice the bot holds to answer the opponent's plays (see Weights).
 */
function diceTempoValue(model, weights = Weights) {
    if (!weights.diceTempo || (model.timing && model.timing.opponentActsThisRound === false)) {
        return 0;
    }

    return weights.diceTempo * Math.min(model.me.dice, model.opponent.dice);
}

/**
 * With pbThreat: a share of what the opponent's next attack on the bot's phoenixborn is
 * expected to cost it (BotThreat).
 */
function threatCost(model, weights = Weights) {
    if (!weights.threatShare) {
        return 0;
    }

    const scale = { lifeValue, unitValue: (unit) => modelUnitValue(unit, weights) };
    return weights.threatShare * BotThreat.roundThreat(model, scale).cost;
}

/**
 * What the units destroyed in the model (taken off, or with damage up to their life) give
 * `me` through its death triggers (BotDeathTriggers), when it counts them.
 */
function deathTriggerValue(model, weights = Weights) {
    if (!model.triggers) {
        return 0;
    }

    const dead = (side) => [...side.destroyed, ...side.units.filter((u) => u.damage >= u.life)];
    return model.triggers.value(
        { own: dead(model.me), opponent: dead(model.opponent) },
        model.opponent.pbLife,
        evaluationScale(weights)
    );
}

/**
 * The parts of the evaluation BotDeathTriggers values its effects with.
 */
function evaluationScale(weights = Weights) {
    return {
        lifeValue,
        readyDie: weights.readyDie,
        unitValue: (card) =>
            modelUnitValue(
                {
                    attack: card.attack || 0,
                    life: card.life || 0,
                    damage: 0,
                    dice: diceCost(card),
                    abilities: abilityCount(card)
                },
                weights
            )
    };
}

/**
 * What the side's units are expected to cost its phoenixborn over the rounds counted
 * (weights.harmRounds): the life points they would take, from the top, valued as lifeValue
 * values them. Never a defeat: the controller can still be rid of them.
 */
function harmCost(side, weights) {
    if (!weights.harmRounds) {
        return 0;
    }

    let remaining = side.units
        .filter((unit) => unit.harm > 0 && unit.damage < unit.life)
        .reduce((sum, unit) => sum + unit.harm * weights.harmRounds, 0);
    let cost = 0;
    for (let n = side.pbLife; remaining > 0 && n >= 1; n--) {
        const take = Math.min(1, remaining);
        cost += take * (weights.lifeBase + weights.lifeUrgency / n);
        remaining -= take;
    }

    return cost;
}

function sideValue(side, weights) {
    return (
        lifeValue(side.pbLife) -
        harmCost(side, weights) +
        side.units.reduce((sum, unit) => sum + modelUnitValue(unit, weights), 0) +
        side.hand * weights.hand +
        side.dice * weights.readyDie +
        side.spells.size * weights.readySpell
    );
}

module.exports = {
    BoardModel,
    evaluate,
    evaluationScale,
    harmCost,
    threatCost,
    lifeValue,
    modelUnitValue,
    diceCost,
    Weights,
    Defeat
};
