const _ = require('underscore');
const { CardType } = require('../../constants');
const { isChained } = require('../chained');

// the most ready spells the bot chooses for its first five, leaving room for units to play in
// round 1
const MaxSpells = 3;

const FirstFiveSize = 5;

// the order of the card types the bot fills its first five with, after its ready spells
const TypeOrder = [CardType.Ally, CardType.ActionSpell, CardType.Upgrade, CardType.ReactionSpell];

/**
 * Chooses the bot's first five, as players do: its ready spells (books) first, as round 1 is
 * when the spellboard is set out, summon spells whose conjurations are in its archives before
 * the others, up to MaxSpells and its spellboard; then units, the cheapest first; then other
 * spells, reaction spells last. Only cards its dice pool can pay for are chosen; the prompt
 * fills any slots left at random.
 *
 * With the profile's firstFiveDice, the numbers of books, units and others stay the same, but
 * which of them it takes is what uses the most of its dice in round 1 (spendingDice), not the
 * cheapest units and the first books.
 *
 * Cards on the Chained List (game/chained.js) are never in the bot's first five, whatever the
 * deck marks: it leaves them out of the cards it chooses and of those it fills in at random.
 *
 * The profile's firstFive setting: 'choose' keeps the cards the deck marks as its first five
 * and chooses the rest; 'own' ignores the marks and chooses all five; 'random' ignores the
 * marks and takes five at random; 'marked' (or unset, as in baseline) keeps the marks and
 * fills the rest at random, as the bot did before.
 */
class BotFFStrategy {
    constructor(player) {
        this.player = player;
    }

    execute(prompt) {
        const player = this.player;
        const mode = (player.profile && player.profile.firstFive) || 'marked';
        if (mode === 'own' || mode === 'random') {
            prompt.menuCommand(player, 'clear');
        }

        const selected = () => prompt.selectedCards[player.name];
        // the Chained List: a chained card the deck marks comes out again (clicked off), and the
        // bot says so in the game chat, as the player may expect to see it
        for (const card of selected().filter((c) => isChained(c.id))) {
            prompt.onCardClicked(player, card);
            player.game.gameChat.addChatMessage(
                '{0} {1}',
                player,
                `${card.name} is chained, so removing from first five`
            );
        }

        if (mode === 'choose' || mode === 'own') {
            this.selectAll(prompt, this.choose(selected()));
        }

        // the prompt fills the slots left at random; with a chained card in the deck, which it
        // might draw, the bot fills them at random itself
        if (player.deck.some((c) => isChained(c.id))) {
            const names = new Set(selected().map((c) => c.name));
            this.selectAll(
                prompt,
                _.shuffle(player.deck).filter((c) => {
                    const fresh = !names.has(c.name) && !isChained(c.id);
                    names.add(c.name);
                    return fresh;
                })
            );
        }

        // done - fill any slots left with random cards
        prompt.handleDoneCommand(player);
    }

    // selects the cards in order until five are selected
    selectAll(prompt, cards) {
        const player = this.player;
        for (const card of cards) {
            if (prompt.selectedCards[player.name].length >= FirstFiveSize) {
                break;
            }

            // the prompt refuses a card a uniqueness rule rules out
            prompt.onCardClicked(player, card);
        }
    }

    /**
     * @param {Object[]} selected - the cards already chosen
     * @returns {Object[]} the cards to add, best first, one of each name
     */
    choose(selected = []) {
        const player = this.player;
        const names = new Set(selected.map((c) => c.name));
        const candidates = [];
        for (const card of player.deck) {
            if (!names.has(card.name) && !isChained(card.id) && this.payable(card)) {
                names.add(card.name);
                candidates.push(card);
            }
        }

        const spellRoom = Math.min(
            MaxSpells,
            player.phoenixborn ? player.phoenixborn.spellboard : MaxSpells
        );
        const spells = candidates
            .filter((c) => c.type === CardType.ReadySpell)
            .sort((a, b) => this.summonsFromArchives(b) - this.summonsFromArchives(a))
            .slice(0, Math.max(0, spellRoom - selected.filter(isReadySpell).length));
        if (player.profile && player.profile.firstFiveDice) {
            const best = this.spendingDice(selected, candidates, spells);
            if (best) {
                return best;
            }
        }

        const others = candidates
            .filter((c) => TypeOrder.includes(c.type))
            .sort(
                (a, b) =>
                    TypeOrder.indexOf(a.type) - TypeOrder.indexOf(b.type) ||
                    diceCount(a) - diceCount(b) ||
                    unitStats(b) - unitStats(a)
            );

        return [...spells, ...others];
    }

    /**
     * With firstFiveDice: the cards that fill the first five and use the most of the bot's dice
     * in round 1, without needing more than it has: playing the first five, using its ready
     * spells once and using the phoenixborn's ability once, as the deck stats count round 1
     * (client/Components/Decks/deckStats.mjs). As many books as there would be otherwise, and
     * as many units as there is room for, come before the dice used; between equals, the units
     * with the most attack and life.
     * @param {Object[]} selected - the cards already chosen
     * @param {Object[]} candidates - the cards that can be added, one of each name
     * @param {Object[]} spells - the ready spells chosen without this setting: how many to take,
     *   and how many of them summon from the archives
     * @returns {Object[]|null} the cards to add, or null when no set fits the dice
     */
    spendingDice(selected, candidates, spells) {
        const pool = this.player.dice;
        const slots = Math.max(0, FirstFiveSize - selected.length);
        const bookCount = Math.min(slots, spells.length);
        const summons = (cards) => cards.reduce((n, c) => n + this.summonsFromArchives(c), 0);
        const wantedSummons = summons(spells.slice(0, bookCount));
        const bookSets = combinations(candidates.filter(isReadySpell), bookCount).filter(
            (set) => summons(set) === wantedSummons
        );

        // units before other spells, so a type is only used once those before it run out
        const others = [];
        let room = slots - bookCount;
        for (const type of TypeOrder) {
            const cards = candidates.filter((c) => c.type === type);
            const count = Math.min(room, cards.length);
            others.push(combinations(cards, count));
            room -= count;
        }

        const otherSets = others.reduce(
            (sets, choices) => sets.flatMap((set) => choices.map((c) => [...set, ...c])),
            [[]]
        );

        const pb = this.player.phoenixborn;
        const fixed = [
            ...selected.flatMap(roundOneCosts),
            ...(pb ? [(pb.cardData || {}).effectMagicCost] : [])
        ];
        let best = null;
        for (const books of bookSets) {
            for (const other of otherSets) {
                const cards = [...books, ...other];
                const costs = [...fixed, ...cards.flatMap(roundOneCosts)];
                const dice = costs.reduce((sum, cost) => sum + costTotal(cost), 0);
                const stats = cards.reduce((sum, card) => sum + unitStats(card), 0);
                const better =
                    !best || dice > best.dice || (dice === best.dice && stats > best.stats);
                if (better && canPay(costs, pool)) {
                    best = { cards, dice, stats };
                }
            }
        }

        return best && best.cards;
    }

    // whether the dice pool holds the magics the card's play cost, and for a ready spell its
    // abilities' cost, needs
    payable(card) {
        const magics = new Set(this.player.dice.map((d) => d.magic));
        const data = card.cardData || {};
        const costs = [data.magicCost];
        if (card.type === CardType.ReadySpell) {
            costs.push(data.effectMagicCost);
        }

        return costs.every(
            (cost) =>
                Object.values(cost || {}).reduce((sum, n) => sum + (n || 0), 0) <=
                    this.player.dice.length &&
                Object.keys(cost || {}).every(
                    (key) =>
                        key === 'basic' ||
                        key.split('/').some((option) => magics.has(option.trim().split(':')[0]))
                )
        );
    }

    // 1 for a summon spell whose conjurations are in the archives, 0 otherwise
    summonsFromArchives(card) {
        const conjurations = (card.cardData && card.cardData.conjurations) || [];
        return conjurations.length > 0 &&
            conjurations.every((c) => this.player.archives.some((a) => a.id === c.stub))
            ? 1
            : 0;
    }
}

function isReadySpell(card) {
    return card.type === CardType.ReadySpell;
}

function costTotal(cost) {
    return Object.values(cost || {}).reduce((sum, n) => sum + (n || 0), 0);
}

function diceCount(card) {
    return costTotal(card.cardData && card.cardData.magicCost);
}

// what a card of the first five costs in round 1: playing it, and for a ready spell using it
function roundOneCosts(card) {
    const data = card.cardData || {};
    return card.type === CardType.ReadySpell
        ? [data.magicCost, data.effectMagicCost]
        : [data.magicCost];
}

/**
 * Whether the dice pay for all the costs together, by magic: a class or power cost takes a die of
 * its magic (meditation turns dice to the side needed), a parallel cost one of either of its
 * magics, and a basic cost any die.
 */
function canPay(costs, dice) {
    const left = {};
    for (const die of dice) {
        left[die.magic] = (left[die.magic] || 0) + 1;
    }

    let basic = 0;
    const parallel = [];
    for (const cost of costs) {
        for (const [key, count] of Object.entries(cost || {})) {
            const magics = key.split('/').map((option) => option.trim().split(':')[0]);
            if (magics[0] === 'basic') {
                basic += count;
            } else if (magics.length > 1) {
                parallel.push(...Array(count).fill(magics));
            } else {
                left[magics[0]] = (left[magics[0]] || 0) - count;
            }
        }
    }

    if (Object.values(left).some((n) => n < 0)) {
        return false;
    }

    const payParallel = (index) => {
        if (index === parallel.length) {
            return Object.values(left).reduce((sum, n) => sum + n, 0) >= basic;
        }

        return parallel[index].some((magic) => {
            if (!left[magic]) {
                return false;
            }

            left[magic]--;
            const paid = payParallel(index + 1);
            left[magic]++;
            return paid;
        });
    };
    return payParallel(0);
}

// every way to take that many of the items, in their order
function combinations(items, count) {
    if (count === 0) {
        return [[]];
    }

    return items.flatMap((item, i) =>
        combinations(items.slice(i + 1), count - 1).map((rest) => [item, ...rest])
    );
}

function unitStats(card) {
    const data = card.cardData || {};
    return (Number(data.attack) || 0) + (Number(data.life) || 0);
}

module.exports = BotFFStrategy;
