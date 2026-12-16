// How a bot plays: which of its decision rules are on. 'baseline' keeps the first version's
// behaviour, so changes can be measured against it (server/scripts/botGames.js --bot1/--bot2).
// Phase 3 will add per-deck profiles here.

const Profiles = {
    baseline: {
        name: 'baseline',
        // block and guard only as the Chimera does: units with guard abilities, PB guard on a roll
        smartDefence: false,
        // block only when the fight is worth it, or the damage would be lethal
        chumpBlocks: false,
        // attack the phoenixborn with one unit, the leftmost that can attack
        plannedAttack: false,
        // choose ability targets at random
        smartTargets: false,
        // never use the phoenixborn's abilities
        phoenixbornAbilities: false,
        // never use dice powers
        dicePowers: false,
        // the phoenixborn guards units that would lose their fight, whatever they are worth
        pbGuardTrades: false,
        // never meditate
        meditateForDice: false
    },
    default: {
        name: 'default',
        smartDefence: true,
        // also chump block with a unit worth less than the damage it stops
        chumpBlocks: true,
        // score every attack (BotAttackPlanner) and make the best, if any is worth it
        plannedAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        // the natural power: 1 damage that destroys an opposing unit
        dicePowers: true,
        pbGuardTrades: false,
        meditateForDice: true
    },
    // experiment: the phoenixborn also guards units that would trade, if they are worth keeping.
    // Against the trade-based attack it then had (December 2026): 52% over 1200 Adventuring Party
    // games, 50% over 560 precon games
    guardTrades: {
        name: 'guardTrades',
        smartDefence: true,
        chumpBlocks: true,
        plannedAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        dicePowers: true,
        pbGuardTrades: true,
        meditateForDice: true
    }
};

function getProfile(name = 'default') {
    const profile = Profiles[name];
    if (!profile) {
        throw new Error(`Unknown bot profile ${name}; known: ${Object.keys(Profiles).join(', ')}`);
    }

    return profile;
}

module.exports = { getProfile, profileNames: Object.keys(Profiles) };
