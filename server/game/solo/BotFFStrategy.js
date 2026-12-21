const _ = require('underscore');
const { CardType } = require('../../constants');
const { isChained } = require('../chained');

// the most ready spells the bot chooses for its first five, leaving room for units to play in
// round 1
const MaxSpells = 3;

// the order of the card types the bot fills its first five with, after its ready spells
const TypeOrder = [CardType.Ally, CardType.ActionSpell, CardType.Upgrade, CardType.ReactionSpell];

/**
 * Chooses the bot's first five, as players do: its ready spells (books) first, as round 1 is
 * when the spellboard is set out, summon spells whose conjurations are in its archives before
 * the others, up to MaxSpells and its spellboard; then units, the cheapest first; then other
 * spells, reaction spells last. Only cards its dice pool can pay for are chosen; the prompt
 * fills any slots left at random.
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
        this.announceChained();

        // the Chained List: a chained card the deck marks comes out again (clicked off)
        for (const card of selected().filter((c) => isChained(c.id))) {
            prompt.onCardClicked(player, card);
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

    // the bot says in the game chat, once for each chained card its deck holds, that it leaves
    // the card out of its first five
    announceChained() {
        const player = this.player;
        const names = new Set(
            [...player.hand, ...player.deck].filter((c) => isChained(c.id)).map((c) => c.name)
        );
        for (const name of names) {
            player.game.gameChat.addChatMessage(
                '{0} {1}',
                player,
                `${name} is chained, so removing from first five`
            );
        }
    }

    // selects the cards in order until five are selected
    selectAll(prompt, cards) {
        const player = this.player;
        for (const card of cards) {
            if (prompt.selectedCards[player.name].length >= 5) {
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

function diceCount(card) {
    const cost = (card.cardData && card.cardData.magicCost) || {};
    return Object.values(cost).reduce((sum, n) => sum + (n || 0), 0);
}

function unitStats(card) {
    const data = card.cardData || {};
    return (Number(data.attack) || 0) + (Number(data.life) || 0);
}

module.exports = BotFFStrategy;
