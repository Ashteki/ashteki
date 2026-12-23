const { CardType } = require('../../constants');

// whether each card (by id) has a focus ability, worked out once from its code
const known = new Map();

/**
 * Focus for the bot: which ready spells have a focus ability, and what a card that focuses
 * another (Resonance: played under a ready spell, which it focuses one more time) can go on.
 *
 * The card data has no mark for a focus ability, and the unreleased cards have no text, so it is
 * read from the card's code: every focus ability reads the spell's `focus` (Summon Masked Wolf's
 * `context.source.focus`) or pays `costs.focus(n)` (Tailwind). Comments are left out.
 */
class BotFocus {
    /**
     * @param {Object} card
     * @returns {boolean} whether the card is a ready spell with a focus ability
     */
    static hasFocusAbility(card) {
        if (!card || card.type !== CardType.ReadySpell) {
            return false;
        }

        if (!known.has(card.id)) {
            const code = card.constructor.toString().replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
            known.set(card.id, /\.focus\b/.test(code));
        }

        return known.get(card.id);
    }

    /**
     * @param {Object} card
     * @returns {boolean} whether the card is played under another ready spell, which it focuses
     *   (Resonance)
     */
    static focusesAnother(card) {
        return !!(card && card.isPlayedToExistingSpellboardSlot);
    }

    /**
     * The ready spells on the player's spellboard that `card` (Resonance) could focus and that
     * have a focus ability to gain from it. Resonance cannot go under another Resonance.
     */
    static focusTargets(player, card) {
        return player.spellboard.filter(
            (spell) => spell !== card && spell.id !== card.id && BotFocus.hasFocusAbility(spell)
        );
    }

    /**
     * With the focusAbilities profile setting: whether playing `card` would focus no spell with a
     * focus ability, and so do nothing the bot wants: Resonance on Summon Vampire Bat Swarm.
     */
    static wasted(player, card) {
        return (
            !!(player.profile && player.profile.focusAbilities) &&
            card.location === 'hand' &&
            BotFocus.focusesAnother(card) &&
            BotFocus.focusTargets(player, card).length === 0
        );
    }
}

module.exports = BotFocus;
