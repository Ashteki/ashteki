// How a bot plays: which of its decision rules are on. 'baseline' keeps the first version's
// behaviour, so changes can be measured against it (server/scripts/botGames.js --bot1/--bot2).
// Phase 3 will add per-deck profiles here.

const Profiles = {
    baseline: {
        name: 'baseline',
        // block and guard only as the Chimera does: units with guard abilities, PB guard on a roll
        smartDefence: false,
        // attack the phoenixborn with one unit, the leftmost that can attack
        smartAttack: false,
        // choose ability targets at random
        smartTargets: false,
        // never use the phoenixborn's abilities
        phoenixbornAbilities: false,
        // the phoenixborn guards units that would lose their fight, whatever they are worth
        pbGuardTrades: false,
        // never meditate
        meditateForDice: false
    },
    default: {
        name: 'default',
        smartDefence: true,
        smartAttack: false,
        smartTargets: true,
        phoenixbornAbilities: true,
        pbGuardTrades: false,
        meditateForDice: true
    },
    // experiment: the phoenixborn also guards units that would trade, if they are worth keeping.
    // On top of aggressive, as only its attacks give the other bot units to guard. Against
    // aggressive (December 2026): 52% over 1200 Adventuring Party games, 50% over 560 precon games
    guardTrades: {
        name: 'guardTrades',
        smartDefence: true,
        smartAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        pbGuardTrades: true,
        meditateForDice: true
    },
    // trade-based attacks: still behind default in the benchmark (48% over 1200 Adventuring Party
    // games, December 2026), so the attack choice needs more work before it is switched on
    aggressive: {
        name: 'aggressive',
        smartDefence: true,
        smartAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        pbGuardTrades: false,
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
