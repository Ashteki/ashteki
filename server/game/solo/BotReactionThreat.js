const { AbilityType, CardType } = require('../../constants');
const Dice = require('../dice');

// the reaction and interrupt abilities a player chooses to use (forced ones always happen)
const OptionalTypes = [AbilityType.Reaction, AbilityType.Interrupt];
// copies of a card a deck may hold, assumed for a reaction spell seen when the list is hidden
const MaxCopies = 3;

/**
 * What the bot's opponent could react with: the reactions and interrupts on its cards in play,
 * and the reaction spells it may hold, each with the events that trigger it, the dice it costs
 * and the chance the opponent has it. Only threats the opponent can pay for with its ready dice
 * are listed, so the model answers "which reactions would those dice switch off".
 *
 * What the bot may know: the opponent's dice and cards in play are public. Its deck list is
 * known when the game's format is precon or the deck is a precon, and then the cards not yet
 * seen are those in its hand and deck. Otherwise only reaction spells already seen this game
 * (in its discard pile) count, assuming up to MaxCopies copies.
 */
class BotReactionThreat {
    /**
     * @param {Object} player - the bot; the model is of its opponent
     */
    constructor(player) {
        this.player = player;
    }

    get opponent() {
        return this.player.opponent;
    }

    /**
     * @param {Object[]} [dice] - the opponent's dice to judge with, real or as plain objects
     *   ({ magic, level, exhausted }), to ask what a change to them would do
     * @returns {{card: Object, ability: Object, spell: boolean, events: string[],
     *   diceReq: Object[], chance: number}[]}
     */
    threats(dice) {
        const opponent = this.opponent;
        if (!opponent) {
            return [];
        }

        const pool = dice || opponent.dice;
        return this.allThreats().filter((threat) => Dice.canMatch(pool, threat.diceReq));
    }

    /**
     * Every threat, whether the opponent's dice can pay for it or not: filter them with
     * Dice.canMatch to judge several dice pools without working the threats out again.
     */
    allThreats() {
        if (!this.opponent) {
            return [];
        }

        return [...this.inPlayThreats(), ...this.spellThreats()];
    }

    /**
     * How likely the opponent is to react to any of these events, as the sum of the chances of
     * the threats that listen for them (so it can exceed 1 when several might).
     * @param {string[]} eventNames - e.g. ['onAttackersDeclared']
     * @param {Object[]} [dice] - as for threats
     */
    exposure(eventNames, dice) {
        return this.threats(dice)
            .filter((threat) => threat.events.some((name) => eventNames.includes(name)))
            .reduce((sum, threat) => sum + threat.chance, 0);
    }

    // reactions printed on the opponent's phoenixborn, units and spellboard
    inPlayThreats() {
        const opponent = this.opponent;
        const cards = [
            ...(opponent.phoenixborn ? [opponent.phoenixborn] : []),
            ...opponent.unitsInPlay,
            ...opponent.spellboard
        ];

        return cards.flatMap((card) =>
            optionalAbilities(card)
                .filter(
                    (ability) =>
                        (!card.exhausted || ability.properties.inexhaustible) &&
                        locationsOf(ability).includes(card.location) &&
                        !(ability.limit && ability.limit.isAtMax(opponent)) &&
                        (!ability.properties.isLimited || opponent.canPlayLimited())
                )
                .map((ability) => this.threat(card, ability, false, 1))
        );
    }

    // reaction spells the opponent may hold
    spellThreats() {
        const opponent = this.opponent;
        if (opponent.hand.length === 0 || !opponent.canPlayLimited()) {
            return [];
        }

        const unseen = opponent.hand.length + opponent.deck.length;
        return this.possibleSpells().flatMap(({ card, copies }) => {
            const chance = chanceInHand(unseen, copies, opponent.hand.length);
            return optionalAbilities(card).map((ability) =>
                this.threat(card, ability, true, chance)
            );
        });
    }

    /**
     * One card for each reaction spell the opponent may hold, with how many copies of it may be
     * among its unseen cards (hand and deck).
     */
    possibleSpells() {
        const opponent = this.opponent;
        const byStub = new Map();
        if (this.deckListKnown()) {
            for (const card of [...opponent.hand, ...opponent.deck]) {
                if (card.type === CardType.ReactionSpell) {
                    const entry = byStub.get(card.id) || { card, copies: 0 };
                    entry.copies++;
                    byStub.set(card.id, entry);
                }
            }

            return [...byStub.values()];
        }

        for (const card of opponent.discard) {
            if (card.type === CardType.ReactionSpell) {
                const entry = byStub.get(card.id) || { card, copies: MaxCopies };
                entry.copies--;
                byStub.set(card.id, entry);
            }
        }

        return [...byStub.values()].filter((entry) => entry.copies > 0);
    }

    deckListKnown() {
        const game = this.player.game;
        const deckData = this.opponent.deckData || {};
        return game.gameFormat === 'precon' || deckData.precon_id != null;
    }

    threat(card, ability, spell, chance) {
        const context = ability.createContext(this.opponent);
        const diceReq = (ability.cost || [])
            .filter((cost) => typeof cost.getDiceReq === 'function')
            .flatMap((cost) => cost.getDiceReq(context));
        return {
            card,
            ability,
            spell,
            events: Object.keys(ability.when || {}),
            diceReq,
            chance
        };
    }
}

function optionalAbilities(card) {
    return card.abilities.reactions.filter((ability) =>
        OptionalTypes.includes(ability.abilityType)
    );
}

function locationsOf(ability) {
    return [].concat(ability.location || []);
}

/**
 * The chance that a hand of `hand` cards, dealt from `unseen` cards holding `copies` of a card,
 * holds at least one of them.
 */
function chanceInHand(unseen, copies, hand) {
    if (copies <= 0 || hand <= 0) {
        return 0;
    }

    let none = 1;
    for (let i = 0; i < hand; i++) {
        none *= Math.max(0, unseen - copies - i) / (unseen - i);
    }

    return 1 - none;
}

module.exports = BotReactionThreat;
module.exports.chanceInHand = chanceInHand;
