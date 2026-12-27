const Card = require('../Card');
const ThenAbility = require('../ThenAbility');

/**
 * A Dragonborn's conjured reaction spell. It is never played: the Dragonborn's ability reveals one
 * at random and resolves it (ResolveConjuredReactionAction). The spell is the source of its
 * ability, so protection from spells applies.
 */
class ConjuredReactionCard extends Card {
    // override this in derived classes
    getReactionProperties() {
        return {};
    }

    getReactionAbility() {
        return new ThenAbility(this.game, this, this.getReactionProperties());
    }
}

module.exports = ConjuredReactionCard;
