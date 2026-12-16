// How a bot plays: which of its decision rules are on. 'baseline' keeps the first version's
// behaviour, so changes can be measured against it (server/scripts/botGames.js --bot1/--bot2).
// Phase 3 will add per-deck profiles here.

const Profiles = {
    baseline: {
        name: 'baseline',
        // block and guard only as the Chimera does: units with guard abilities, PB guard on a roll
        smartDefence: false,
        // attack the phoenixborn with one unit, the leftmost that can attack
        smartAttack: false
    },
    default: {
        name: 'default',
        smartDefence: true,
        smartAttack: false
    },
    // trade-based attacks: not yet better than baseline in the benchmark (December 2026), where
    // the bot's poor ability targeting drowns out its combat choices
    aggressive: {
        name: 'aggressive',
        smartDefence: true,
        smartAttack: true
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
