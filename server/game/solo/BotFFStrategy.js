const { CardType } = require('../../constants');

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

        if (mode === 'choose' || mode === 'own') {
            const selected = () => prompt.selectedCards[player.name];
            for (const card of this.choose(selected())) {
                if (selected().length >= 5) {
                    break;
                }

                // the prompt refuses a card a uniqueness rule rules out
                prompt.onCardClicked(player, card);
            }
        }

        // done - fill any slots left with random cards
        prompt.handleDoneCommand(player);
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
            if (!names.has(card.name) && this.payable(card)) {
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
