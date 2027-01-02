const { BattlefieldTypes, CardType } = require('../../constants');

// What one more status token on a card is worth (Koji Wolfcub's Accelerate Growth, Empower,
// Invigorate, Inheritance), with the statusTokens profile setting: to the card's controller, on
// the board evaluation's scale, where a point is a point of a unit's attack or life. The target
// policy ranks cards by it and the action scorer counts it, so the bot puts a token where it
// does something and keeps the ability while it has no such card.

const first =
    (value, more = 0) =>
    (card) =>
        card.status > 0 ? more : value;
const upTo = (most, value) => (card) => (card.status < most ? value : 0);
const each = (value) => () => value;
// a spell that gains a token only while it has none: more wait their turn
const chant = first(1.5, 0.5);

// the cards that use the tokens on them, by id. A card that uses status tokens and is not here
// is taken to gain nothing
const TokenUses = {
    // units with X attack
    'mirror-spirit': each(1),
    'silver-snake': each(1),
    'squall-stallion': each(1),
    // + 1 life each, and at 2 it can become two Brilliant Thorns
    'luminous-seedling': (card) => [2, 3][card.status] || 1,
    // a Pack Wolf, a Prism Tetra, a turn's + 1 attack or a damage for each
    'wolfpack-leader': (card) => (hasConjuration(card, 'pack-wolf') ? 2 : 0),
    'radiant-leviathan': (card) => (hasConjuration(card, 'prism-tetra') ? 1 : 0),
    'hunt-master': each(1),
    'spear-master': each(1),
    'standard-bearer': each(0.75),
    // a card for each: card draw is worth little
    'temple-elder': each(0.5),
    'wishing-wing': each(1),
    // something for having any
    'cinder-spirit': first(1.5),
    'emberoot-lizard': first(1.5),
    'omen-bringer': first(1),
    'prism-tetra': first(1.5),
    'seafoam-snapper': first(1),
    'time-hopper': (card) =>
        card.status === 0 && spellsOf(card).some((c) => c.id === 'summon-time-hopper' && c.focus)
            ? 1.5
            : 0,
    // it loses attack for each
    'tidal-crab': each(-0.5),
    // ready spells
    augury: each(0.5),
    'chant-of-erosion': chant,
    'chant-of-hostility': chant,
    'chant-of-revenge': chant,
    'chant-of-transfusion': chant,
    'chant-of-worship': first(0.75, 0.25),
    'fighting-spirit': each(1),
    'guilt-link': chant,
    keepsake: each(0.5),
    memorialize: first(0.75, 0.25),
    photovoltaics: upTo(3, 0.5),
    rejuvenate: each(0.5),
    'summon-cinder-spirit': (card) => (hasConjuration(card, 'cinder-spirit') ? 1.5 : 0),
    'summon-fallen': upTo(3, 1),
    // an alteration that keeps its unit exhausted until its tokens are gone
    'deep-freeze': each(-1)
};

// what a token is worth on any of the player's units when it holds a way to spend it
const SpendValue = 1;
const HandSpenders = ['flash-strike', 'wave-crash'];

function hasConjuration(card, id) {
    return card.controller.archives.some((c) => c.id === id);
}

function spellsOf(card) {
    return card.controller.spellboard;
}

class BotStatusTokens {
    static on(player) {
        return !!(player.profile && player.profile.statusTokens);
    }

    // whether the actions do nothing but place status tokens
    static places(actions) {
        return (
            actions.length > 0 &&
            actions.every((action) => action.name === 'addToken' && action.type === 'status')
        );
    }

    /**
     * What one more status token on the card is worth to the player: below 0 when it helps the
     * opponent, or hurts the player's own card.
     */
    static value(player, card) {
        const use = TokenUses[card.id];
        let value = use ? use(card) : 0;
        if (card.type === CardType.Phoenixborn) {
            value += phoenixbornValue(card);
        } else if (BattlefieldTypes.includes(card.type)) {
            value += (card.upgrades || []).some((u) => u.id === 'explosive-growth') ? 2 : 0;
            if (card.controller === player && value < SpendValue && canSpend(player, card)) {
                value = SpendValue;
            }
        }

        return card.controller === player ? value : 0 - value;
    }

    /**
     * A card as the target of status tokens: above 0 when it is worth choosing. Where a token
     * does nothing, the player's own units come first (it may find a use later) and the
     * opponent's cards last.
     */
    static score(player, card) {
        const value = BotStatusTokens.value(player, card);
        if (value > 0) {
            return 10 + value;
        }

        if (value < 0) {
            return -10 + value;
        }

        if (card.controller !== player) {
            return -2;
        }

        return BattlefieldTypes.includes(card.type) ? 0.1 : -1;
    }
}

// The Awakened State spends its phoenixborn's tokens, 1 damage to a unit and 1 to the
// phoenixborn for each; Concentration attaches it at 7; Soul Delver counts them
function phoenixbornValue(card) {
    const { cardsInPlay, spellboard } = card.controller;
    if ((card.upgrades || []).some((u) => u.id === 'the-awakened-state')) {
        return 2;
    }

    const concentrating = spellboard.some((c) => c.id === 'concentration' && c.focus >= 1);
    return (
        (concentrating ? 0.75 : 0) + (cardsInPlay.some((c) => c.id === 'soul-delver') ? 0.75 : 0)
    );
}

// whether the player could spend a token on this unit: Spear Master takes them from any of its
// controller's units, a focused Empower turns each into a damage, and Wave Crash and Flash
// Strike in hand need one unit with a token
function canSpend(player, card) {
    return (
        player.cardsInPlay.some((c) => c.id === 'spear-master') ||
        player.spellboard.some((c) => c.id === 'empower' && c.focus >= 1) ||
        (card.status === 0 &&
            !player.cardsInPlay.some((c) => c.status > 0) &&
            player.hand.some((c) => HandSpenders.includes(c.id)))
    );
}

BotStatusTokens.TokenUses = TokenUses;

module.exports = BotStatusTokens;
