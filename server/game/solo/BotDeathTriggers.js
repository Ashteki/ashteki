const { CardType } = require('../../constants');
const Dice = require('../dice');

// What units being destroyed is worth to the bot when its deck turns deaths into damage: the
// abilities on its side that fire when a unit is destroyed, with the damage to the opposing
// phoenixborn or the units they give. With the profile setting deathTriggers (the jessaBurn
// profile), the board evaluation, the attack planner and the defence add this to what a unit
// dying costs or gains, so a burn deck trades and chump blocks as its players do.
//
// The cards are known by stub (DeathCards). Each is counted only while it can be used now: on
// the phoenixborn or spellboard, or in hand for a reaction spell; within its limit; and, all
// together, with the dice the bot has ready and the reaction spells it may still play this
// round.

// which deaths a card answers: any unit's, a unit's its owner controls, or only an ally's
const Any = 'any';
const Own = 'own';
const OwnAlly = 'ownAlly';

const DeathCards = {
    // Screams of the Departed: once per turn, 1 basic: 1 damage to a target phoenixborn
    'jessa-na-ni': { from: 'phoenixborn', deaths: Any, pbDamage: 1 },
    // 1 ceremonial power: 2 damage to a target phoenixborn
    'final-cry': { from: 'hand', deaths: Own, pbDamage: 2 },
    // a status token if it has none, spent later with a side action for 1 damage
    'chant-of-revenge': { from: 'spellboard', deaths: OwnAlly, pbDamage: 1, delayed: true },
    // 2 ceremonial class: two 2/1 Sleeping Widows
    'summon-sleeping-widows': {
        from: 'hand',
        deaths: Own,
        summon: { conjuration: 'sleeping-widow', count: 2 }
    }
};

// the share of a delayed effect's value counted now: it still takes an action to cash in
const DelayedShare = 0.75;
// what playing a reaction spell from hand costs, as a card (BotActionScorer's CardPlayed)
const CardPlayed = 0.25;

class BotDeathTriggers {
    /**
     * The triggers for this player, or null when its profile does not count them or it has
     * none ready.
     */
    static forPlayer(player) {
        if (!player || !player.profile || !player.profile.deathTriggers) {
            return null;
        }

        const triggers = new BotDeathTriggers(player);
        return triggers.uses.length > 0 ? triggers : null;
    }

    constructor(player) {
        this.player = player;
        this.dice = player.dice.filter((d) => !d.exhausted);
        this.limited = player.canPlayLimited()
            ? Math.max(0, (player.maxLimited || 1) - (player.limitedPlayed || 0))
            : 0;
        this.uses = this.findUses();
    }

    /**
     * Each use of a death trigger the bot could make now, one for each copy of a reaction spell.
     */
    findUses() {
        const player = this.player;
        const cards = [
            ...(player.phoenixborn ? [player.phoenixborn] : []),
            ...player.spellboard,
            ...player.hand
        ];
        const uses = [];
        for (const card of cards) {
            const known = DeathCards[card.id];
            if (!known || !this.ready(card, known)) {
                continue;
            }

            const ability = deathAbility(card);
            if (!ability) {
                continue;
            }

            uses.push({
                card,
                stub: card.id,
                ...known,
                diceReq: diceReq(ability, player),
                limited: card.type === CardType.ReactionSpell,
                summonCount: known.summon ? this.summonCount(known.summon) : 0
            });
        }

        return uses.filter((use) => use.pbDamage || use.summonCount > 0);
    }

    ready(card, known) {
        if (known.from === 'phoenixborn') {
            const ability = deathAbility(card);
            return (
                card === this.player.phoenixborn &&
                !!ability &&
                !card.exhausted &&
                !(ability.limit && ability.limit.isAtMax(this.player))
            );
        }

        if (known.from === 'spellboard') {
            // a spell that holds its token already gains nothing more
            return card.location === 'spellboard' && !(card.status > 0);
        }

        return card.location === 'hand';
    }

    summonCount(summon) {
        const inArchives = this.player.archives.filter((c) => c.id === summon.conjuration).length;
        return Math.min(summon.count, inArchives);
    }

    /**
     * What the triggers do for these deaths: each use fires once, at most one use of a card
     * for each death, while the ready dice and reaction spell plays last.
     * @param {Object} deaths
     * @param {Object[]} deaths.own - the bot's units destroyed (cards or unit models with card)
     * @param {Object[]} deaths.opponent - the opponent's units destroyed
     * @returns {{pbDamage: number, delayedDamage: number, summoned: Object[], dice: number,
     *   cards: number}}
     */
    resolve({ own = [], opponent = [] }) {
        const result = { pbDamage: 0, delayedDamage: 0, summoned: [], dice: 0, cards: 0 };
        const unused = [...this.uses].sort((a, b) => worth(b) - worth(a));
        const paid = [];
        let limited = this.limited;
        const all = [
            ...own.map((unit) => ({ card: unit.card || unit, own: true })),
            ...opponent.map((unit) => ({ card: unit.card || unit, own: false }))
        ];
        for (const death of all) {
            const fired = new Set();
            for (const use of [...unused]) {
                if (fired.has(use.stub) || !answers(use, death)) {
                    continue;
                }

                if (use.limited && limited <= 0) {
                    continue;
                }

                if (!Dice.canMatch(this.dice, [...paid, ...use.diceReq])) {
                    continue;
                }

                paid.push(...use.diceReq);
                fired.add(use.stub);
                unused.splice(unused.indexOf(use), 1);
                if (use.limited) {
                    limited--;
                    result.cards++;
                }

                result.dice += Dice.getRequiredCount(use.diceReq);
                if (use.delayed) {
                    result.delayedDamage += use.pbDamage || 0;
                } else {
                    result.pbDamage += use.pbDamage || 0;
                }

                for (let i = 0; i < use.summonCount; i++) {
                    result.summoned.push(this.conjuration(use.summon.conjuration));
                }
            }
        }

        result.summoned = result.summoned.filter(Boolean);
        return result;
    }

    conjuration(stub) {
        return this.player.archives.find((c) => c.id === stub) || null;
    }

    /**
     * What these deaths' triggers are worth, on the board evaluation's scale (BotEvaluation),
     * with the opposing phoenixborn at `opponentLife`.
     * @param {Object} deaths - as for resolve
     * @param {number} opponentLife
     * @param {Object} evaluation - BotEvaluation's lifeValue, modelUnitValue and Weights
     *   (passed in, as BotEvaluation requires this module)
     */
    value(deaths, opponentLife, { lifeValue, unitValue, readyDie }) {
        const result = this.resolve(deaths);
        let value = 0;
        if (opponentLife > 0) {
            value += lifeValue(opponentLife) - lifeValue(opponentLife - result.pbDamage);
            const left = opponentLife - result.pbDamage;
            if (left > 0 && result.delayedDamage > 0) {
                value +=
                    (lifeValue(left) - lifeValue(Math.max(1, left - result.delayedDamage))) *
                    DelayedShare;
            }
        }

        value += result.summoned.reduce((sum, card) => sum + unitValue(card), 0);
        value -= result.dice * readyDie + result.cards * CardPlayed;
        return value;
    }
}

function worth(use) {
    return (use.pbDamage || 0) * (use.delayed ? DelayedShare : 1) + use.summonCount * 2;
}

function answers(use, death) {
    if (use.deaths === Any) {
        return true;
    }

    if (!death.own) {
        return false;
    }

    return use.deaths === Own || death.card.type === CardType.Ally;
}

// the card's ability that fires when a unit is destroyed
function deathAbility(card) {
    return card.abilities.reactions.find((ability) => ability.when && ability.when.onCardDestroyed);
}

function diceReq(ability, player) {
    const context = ability.createContext(player);
    return (ability.cost || [])
        .filter((cost) => typeof cost.getDiceReq === 'function')
        .flatMap((cost) => cost.getDiceReq(context));
}

module.exports = BotDeathTriggers;
module.exports.DeathCards = DeathCards;
