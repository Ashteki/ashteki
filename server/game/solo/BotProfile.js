// How a bot plays: which of its decision rules are on. 'baseline' keeps the first version's
// behaviour, so changes can be measured against it (server/scripts/botGames.js --bot1/--bot2).
// Profiles for one deck's plan, such as jessaBurn, are experiments too.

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
        // never use the illusion dice power (with dicePowers on, the bot uses the natural one)
        illusionPower: false,
        // the phoenixborn guards units that would lose their fight, whatever they are worth
        pbGuardTrades: false,
        // never meditate
        meditateForDice: false,
        // play whatever can be paid for, in the order cards come (hand, spellboard, units)
        scoredActions: false,
        // use the first reaction or interrupt offered, whatever it does
        scoredReactions: false,
        // pay costs with whatever dice match first, even those a reaction spell in hand needs
        reserveReactionDice: false,
        // keep the deck's marked first five and fill the rest at random
        firstFive: 'marked'
    },
    default: {
        name: 'default',
        smartDefence: true,
        // also chump block with a unit worth less than the damage it stops
        chumpBlocks: true,
        // score every attack (BotAttackPlanner) and make the best, if any is worth it
        plannedAttack: true,
        // attack before an action that takes the main action when the attack's score, times
        // this, is at least the action's (BotTurnPolicy.attackBefore); 0 attacks only once
        // nothing else is worth doing. Against that (December 2026): 53% over 1200 Adventuring
        // Party games (63% in close matchups), 51% over 600 Ascendancy games; 2 scored 52% and 53%
        attackWeight: 1,
        smartTargets: true,
        phoenixbornAbilities: true,
        // the natural power: 1 damage that destroys an opposing unit
        dicePowers: true,
        pbGuardTrades: false,
        meditateForDice: true,
        // at the start of its turn, meditate when turning one or two dice to their power side
        // lets its dice pay for more of the actions it wants, together, by more than this
        // (BotMeditation.planForRound), as players do to set up the round's dice; 0 for off.
        // Against off (December 2026): 58% over 1200 Adventuring Party games (73% in close
        // matchups), 50% over 600 Ascendancy games; a margin of 1 scored 57% and 51%, 5 scored
        // 55% and 50%
        meditateForRound: 3,
        // once the deck is down to the cards meditation keeps back (8), meditate cards from hand
        // the bot does not want to play (BotMeditation.cardsFor), so it does not pass with dice
        // it cannot use late in a game. Against off (December 2026): 53% over 1200 Adventuring
        // Party close games, 50% over the Ascendancy, Red Rains and time-dice close sets;
        // deaths to a top-of-round swing with 3+ dice left on the last turn 18 to 8 in 400 games
        meditateFromHand: true,
        // a summon spell set out is worth its uses over the rounds likely left, a conjuration's
        // abilities count as an ally's do, and using a spellboard ability that exhausts its card
        // adds expiringUse (default 1), as that use is lost if not taken this round
        // (BotActionScorer). Against off (December 2026): 51% over 1200 Adventuring Party games
        // and 51% over 600 Ascendancy games; agreement with players 38% to 42%
        summonUses: true,
        // the action scorer reads area effects (orderedAoE: Mist Typhoon, Nature's Wrath, 100
        // Blades), applying each to every unit it hits, the bot's own included, and follows the
        // 'then' steps around them (100 Blades' phoenixborn damage, Mist Typhoon's draw).
        // Against off (December 2026): 51% over 1200 Adventuring Party games and 51% over 600
        // Ascendancy games; exact agreement with players 29% to 30%
        areaEffects: true,
        // the action scorer reads every 'then' step, each as the engine would resolve it: its
        // game actions and targets, when the step before did something and its condition
        // holds. Against off (December 2026): 53% over 1200 Adventuring Party games, 51% over
        // 600 Ascendancy games
        thenSteps: true,
        // what each card drawn by an action is worth to the action scorer: card draw is worth
        // little in Ashes, where a die is better spent on the board (the user, 2026-12-18), and
        // a card drawn mostly takes the place of one drawn next round. As a played card costs
        // (0.25), so cycling a card for a die scores below nothing. null counts a drawn card as
        // a card in hand (1). A deck whose engine is card draw would want more
        drawValue: 0.25,
        // an alteration with no printed stat change (unreleased cards have no stats in their
        // data) is judged and scored by the effects it gives its unit (whileAttached): attack and
        // life changes, kept exhausted, others for or against it; text that destroys the unit
        // harms it (Fade Away); a die attach is judged by its die (Scrap Hound). Against off
        // (December 2026): 51% over 1200 Adventuring Party games, 59% over 600 Ascendancy games
        attachedEffects: true,
        // a target that resolves dice's powers (resolveDieAbility: Maeve, Blessing of Lightning,
        // Galewind Hawk, Gathering Clouds) is scored by the powers those dice would resolve, each
        // tried on a copy of the board, those that do good taken; a divine, charm or astral die
        // placed on a unit by what it does there. Against off (December 2026): 50% over 1200
        // Adventuring Party games, 51% over 600 Ascendancy games
        resolveDice: true,
        // the attack planner values phoenixborn damage by the life points it takes, as the board
        // evaluation does (lifeValue), and expects the defender to block only when the block
        // gains more than it costs (a surviving blocker's damage and exhaustion count, and count
        // for the attack). Against off (December 2026): 48% over 762 Adventuring Party games, 51%
        // over 600 Ascendancy games; agreement with players where they attacked the phoenixborn
        // 20% to 35%, overall unchanged at 42%
        pbDamageByLife: true,
        blockCost: true,
        // count what attacking costs the bot's own surviving units: the damage dealt back to
        // them, and their exhaustion while the opponent can still attack (they could have
        // blocked). Schmendrix's report (December 2026): wide swings that were not lethal and
        // left the bot open. Against off: 52% over the Adventuring Party games and 52% over the
        // Ascendancy ones; agreement on phoenixborn attacks 35% to 29%; on by the user's choice
        attackerExhaustion: 'blocks',
        // rule out an attack that exhausts the blockers the bot needs to survive the
        // opponent's next attack, unless it wins the game (BotAttackPlanner.exposesLethal).
        // Durah's game 2: the bot's only unit attacked an exhausted unit, and an unblocked 3
        // attack took its last 3 life
        lethalGuard: true,
        // a phoenixborn attack of 3 or more units counts the attack Group Tactics gives (each
        // Raptor Hatchling 0 + 2), and a unit with no attack but Group Tactics may join one
        // (BotAttackPlanner withGroupTactics); also the opponent's in exposesLethal.
        // nosuchmethod's report (December 2026): 5 Raptor Hatchlings out and no attack at all
        groupTactics: true,
        // Resonance is played only on a ready spell with a focus ability, which its extra focus
        // does something for (BotFocus), and scored as that focus and the 2 dice it readies, not
        // as a ready spell of its own; a second copy of a spell with no focus ability adds
        // nothing. nosuchmethod's report (December 2026): Resonance on Summon Vampire Bat Swarm
        focusAbilities: true,
        // paying for a focused spell whose focus ability needs a power die of its magic spent
        // (Summon Cerulean Diver's 1 damage, Summon Mind Fog Owl's charm power), the bot pays
        // with a ready one of those, when the payoff has an opposing unit to act on
        // (BotPowerPayoff). nosuchmethod's report (December 2026): a focused Cerulean Diver book
        // used twice with sympathy class dice, 2 sympathy power dice ready
        powerPayoffs: true,
        // an attack boost for the turn (Full Moon, Strengthen: an effect that only raises the
        // attack of one of the bot's units until the end of the turn) is paired with an attack:
        // held back, then used just before an attack it adds to, on the unit it adds most to, and
        // scored by that gain (BotAttackGain), nothing once the main action is spent; not a flat
        // bonus. Massive Growth lasts the round, so is scored as before (fleetingAlterations).
        // nosuchmethod's report (December 2026): Full Moon used three times after the main
        // action, with no attack to follow
        turnEffects: true,
        // a unit put into play with the side action (an ally, a summon) is held back unless it
        // attacks this turn, in the best attack, as players play one for the tempo of an
        // attacker the opponent did not see coming; when the bot would pass with its main action
        // unused it plays the unit then (BotTurnPolicy.holdSideUnits, lastChanceAction). Durah's
        // report: Light Swordsman played a turn early, then destroyed by a 1-damage ping before
        // it attacked. Against off (December 2026): 50% over 300 short-test games and over 1120
        // games in the close matchups of the decks with such units; on by the user's choice, as
        // bots rarely punish a unit played early
        sideUnitTempo: true,
        // in round 1, the bot plays the books (ready spells) it wants from hand before it uses
        // a summon, when the book's dice leave the summon payable
        // (BotTurnPolicy.bookBeforeSummon), as players set out their books first; feedback on
        // the bot (December 2026), the user: true in round 1, less so later. Against off: 51%
        // over 1200 close Adventuring Party games, 54% over 200 close Ascendancy games; in every
        // round (true) 50% and 51%
        booksFirst: 'firstRound',
        // an action whose targets are all exhausted opposing units is held while the opponent
        // can still act this round, and used once it has passed or before the bot passes
        // (BotTurnPolicy.holdForLater), as an exhausted unit cannot attack or block again this
        // round and a more valuable target may come later; feedback on the bot (December 2026):
        // Water Blast on an exhausted unit early in the round. Against off: 50% over 300
        // short-test games and 1200 close Adventuring Party games, 48% over 200 close Ascendancy
        // games; on by the user's choice
        exhaustedTargetsLater: true,
        // likewise an action whose damage destroys only cheap opposing units (worth no more than
        // the damage) with damage to spare (BotTurnPolicy.wastesDamage), as a target that takes
        // all of it may come later; feedback on the bot (December 2026): Water Blast, the first
        // move of the round, on a 1/1 Ritualist. Against off: 50% over 1200 close Adventuring
        // Party games and 200 close Ascendancy games (the case is rare); on by the user's choice
        wastedDamageLater: true,
        // a fleeting alteration on the bot's own unit (Massive Growth) is worth only what its
        // attack adds to the best attack this round (BotActionScorer.fleetingAttackGain), not a
        // lasting change to the unit; feedback on the bot (December 2026): Massive Growth on a
        // unit that then attacked one it would have killed anyway, and died when Growth was
        // discarded. Against off: 50% over 300 short-test games, 49% over 1200 close Adventuring
        // Party games, 50% over 200 close Ascendancy games; on by the user's choice
        fleetingAlterations: true,
        // an exhausted unit that leaves play at the end of the round (Shade Prowler's Fade, a
        // unit with Fade Away on it) is worth nothing, so no attack, damage or removal is spent
        // on it (BotLeavingUnits). nosuchmethod's report (December 2026): attacks wasted on
        // exhausted Shade Prowlers
        leavingUnits: true,
        // an ally's abilities that trigger as it comes into play are read by the action scorer
        // (Old Salt's and Anchornaut's Throw 1: nothing worth hitting, nothing added), not
        // counted as a flat point each (BotActionScorer.applyEntersPlay); an action on the ally
        // itself (Old Salt's damage token) is read there, as fixedTargets reads it. Durah's
        // report. Against off (December 2026): 49% over 1200 games in the close Adventuring
        // Party matchups and 200 in the close Ascendancy ones; on by the user's choice
        entersPlayAbilities: true,
        // a summoned conjuration's enters-play abilities are read in the same way, not counted
        // as a flat point each. Schmendrix's report (December 2026): Scrawler summoned first,
        // when its Tag 1 could exhaust nothing
        summonedAbilities: true,
        // a copy destroyed at the end of the turn (Hope Everthorn's Duplicate) is worth only what
        // it does this turn, and one made for an attack waits for it (BotTurnCopy). From
        // Schmendrix's game (December 2026): a Scrawler copied to exhaust a Scrawler
        turnCopies: true,
        // the bot also uses the actions of the alterations it controls on its units and
        // phoenixborn, whoever played them (BotPlayer.alterations), and the action scorer reads
        // an alteration discarding itself as its effects coming off the unit
        // (BotActionScorer.removeAttachedEffects): Hostage's Ransom readies the unit. Durah's
        // report: a Shattered Sentinel kept a Hostage all of round 2 while the bot had cards in
        // hand it could not use
        alterationActions: true,
        // a cost that discards a card from hand (Summon Black Coil, Ransom) costs as a card
        // played from hand does, 0.25 a card (BotActionScorer.discardCost); the user's request
        discardCosts: true,
        // a harmful first step that pays for the steps after it is a cost they must outweigh,
        // and with nothing to gain from them the play is not worth making; an alteration
        // discarded is judged by what its unit is without it (BotAlterationLoss), so losing a
        // helpful one (Ice Buff) costs and losing a harmful one (Regress) gains, payoff or not.
        // nosuchmethod's report (December 2026): Shattering Fist discarded Ice Buff with only a
        // concealed Stormwind Sniper to hit, so nothing took the 3 wounds
        payoffCosts: true,
        // the opponent's dice an ability re-rolls (Victoria Glassfire's Surprise!) are its power
        // dice, then class, as many as are worth the bot's own re-roll that follows (its basic
        // dice first), and the ability is scored by those dice (BotReroll). nosuchmethod's report
        // (December 2026): Bound Soul used Surprise! each round and re-rolled 0 dice
        opponentRerolls: true,
        // Keepsake's status tokens count for half the damage they would do, when a re-roll gains
        // them and when the spell is set out with an ability in play to fill it; the bot sets it
        // out before it re-rolls (BotReroll). nosuchmethod's report (December 2026): Keepsake was
        // set out after Surprise! and never got a token
        tokenSpells: true,
        // a status token the bot places (Koji Wolfcub's Accelerate Growth, Empower, Invigorate)
        // goes on the card that gains most by it (BotStatusTokens), not the one with the most
        // attack and life, and the ability is kept while no card has a use for a token.
        // Brancus's report (January 2027): Koji put every token on himself
        statusTokens: true,
        // score each action by its predicted change to the board evaluation (BotActionScorer),
        // take the best first, and skip those not worth their costs
        scoredActions: true,
        // what each die it took to bring a unit into play adds to the unit's value
        unitDiceValue: 0,
        // what each ability a unit has adds to its value, when attacking, blocking and scoring
        // actions (BotCombat abilityCount); 0 counts attack and life only
        unitAbilityValue: 0,
        // score each reaction or interrupt offered (BotActionScorer), use the best if it is worth
        // its costs, otherwise pass; with reserveReactionDice, against the bot without both
        // (December 2026): 51% over 560 precon games (54% in close matchups), 50% over 1200
        // Adventuring Party games (51%)
        scoredReactions: true,
        // pay other costs without the dice a reaction spell in hand needs, when possible
        reserveReactionDice: true,
        // keep the deck's marked first five and choose the rest: ready spells first, then
        // units, cheapest first (BotFFStrategy), as players do; before (December 2026) the rest
        // were random, and a deck with no marked first five often opened with one book of four
        firstFive: 'choose',
        // the cards chosen for the first five are those that together use the most of the ten
        // dice in round 1, not the cheapest (BotFFStrategy.spendingDice). Schmendrix's report
        // (December 2026): a first five of six dice, with Master Vampire left in the deck
        firstFiveDice: true
    },
    // experiment: the illusion dice power lowers the opposing dice that switch off the most
    // expected harm from the opponent's reactions (BotDiceLowering), when the die is spare
    illusion: {
        name: 'illusion',
        smartDefence: true,
        chumpBlocks: true,
        plannedAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        dicePowers: true,
        illusionPower: true,
        pbGuardTrades: false,
        meditateForDice: true,
        scoredActions: true,
        unitDiceValue: 0,
        scoredReactions: true,
        reserveReactionDice: true
    },
    // experiment: a unit is also worth the dice it took to bring into play (its play cost, or
    // its summon cost), so removing a unit that cost three dice with one die scores higher.
    // Against default (December 2026): 50% over 1200 Adventuring Party games, 50% over 560
    // precon games
    unitDice: {
        name: 'unitDice',
        smartDefence: true,
        chumpBlocks: true,
        plannedAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        dicePowers: true,
        pbGuardTrades: false,
        meditateForDice: true,
        scoredActions: true,
        unitDiceValue: 1,
        scoredReactions: true,
        reserveReactionDice: true
    },
    // experiment: a unit is also worth 1 for each ability it has (its actions, reactions and
    // persistent effects), so the bot prefers to kill, and keep, units that do something
    unitAbilities: {
        name: 'unitAbilities',
        smartDefence: true,
        chumpBlocks: true,
        plannedAttack: true,
        smartTargets: true,
        phoenixbornAbilities: true,
        dicePowers: true,
        pbGuardTrades: false,
        meditateForDice: true,
        scoredActions: true,
        unitDiceValue: 0,
        unitAbilityValue: 1,
        scoredReactions: true,
        reserveReactionDice: true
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
        meditateForDice: true,
        scoredActions: true,
        scoredReactions: true,
        reserveReactionDice: true
    }
};

// Experiments made from default with a few settings changed.
const Experiments = {
    // the bot meditates for an action it cannot pay for when that scores more than the best
    // action it can pay for (by BotTurnPolicy's MeditateMargin), not only when it can pay for
    // none
    // (December 2026): 51% against default over 1200 Adventuring Party games (54% in close
    // matchups), 50% over 600 Ascendancy games
    meditateMore: { meditateForBetter: true },
    // the bot attacks only once nothing else is worth doing, as default did before attackWeight
    attackLate: { attackWeight: 0 },
    // the bot meditates only for an action it cannot pay for, as default did before
    // meditateForRound
    meditateLate: { meditateForRound: 0 },
    // the bot also uses the charm, divine, astral and sympathy dice powers, with a die no
    // affordable action needs, and the natural power before its cards when the die is spare
    // (BotTurnPolicy.weightSpareDicePower)
    dicePowersMore: { moreDicePowers: true },
    // side-action units played whenever they score, as before sideUnitTempo
    sideEager: { sideUnitTempo: false },
    // summons used whenever they outscore a book, as before booksFirst; booksFirstAlways plays
    // the books first in every round, not only round 1
    booksLate: { booksFirst: false },
    booksFirstAlways: { booksFirst: true },
    // actions on exhausted units taken whenever they score, as before exhaustedTargetsLater
    exhaustedNow: { exhaustedTargetsLater: false },
    // damage that overkills a cheap unit dealt whenever it scores, as before wastedDamageLater
    wastedDamageNow: { wastedDamageLater: false },
    // a fleeting alteration scored as a lasting stat change, as before fleetingAlterations
    fleetingFlat: { fleetingAlterations: false },
    // a unit that leaves play this round counted in full once exhausted, as before leavingUnits
    leavingFull: { leavingUnits: false },
    // a swap of a unit's attack and life for the turn (Magnificence, Body Inversion, Umbral
    // Acrobat's Invert) is read: the target policy scores it by what it sets up (an opposing
    // unit destroyed, now or by the ability's later damage; more attack for the bot's own unit
    // that can still attack), and the scorer swaps the unit in its board model, lets the later
    // steps act on it, and swaps it back before judging the board; the policy ranks the later
    // steps' targets by the model's life and damage (BotChoicePolicy.scoreSwap,
    // BotActionScorer.applySwap)
    // with rerollValue the scorer counts each of its basic dice a re-roll would improve
    // (Magnificence: BotActionScorer.applyReroll)
    statSwap: { statSwaps: true, rerollValue: 0.1 },
    // an ally's abilities that trigger as it comes into play count a flat point each, as
    // before entersPlayAbilities
    entersPlayFlat: { entersPlayAbilities: false },
    // the same for a summoned conjuration's, as before summonedAbilities
    summonedFlat: { summonedAbilities: false },
    // Duplicate as before turnCopies: a flat 1, less its die
    copiesFlat: { turnCopies: false },
    // the actions of alterations on the bot's units left unused, as before alterationActions
    alterationsIgnored: { alterationActions: false },
    // discard costs count nothing, as before discardCosts
    discardFree: { discardCosts: false },
    // a first step that pays for the next counts as a gain when it cannot be read, as before
    // payoffCosts
    payoffIgnored: { payoffCosts: false },
    // Surprise! scored a flat 1 and re-rolling nothing, as before opponentRerolls
    rerollsFlat: { opponentRerolls: false },
    // Keepsake a ready spell like any other, as before tokenSpells
    tokensIgnored: { tokenSpells: false },
    // status tokens on the biggest card, as before statusTokens
    tokensAnywhere: { statusTokens: false },
    // attacks may leave the phoenixborn open to a lethal attack, as before lethalGuard
    lethalOpen: { lethalGuard: false },
    // units with no attack never attack, Group Tactics or not, as before groupTactics
    groupTacticsIgnored: { groupTactics: false },
    // focus counted for any ready spell, Resonance on any of them, as before focusAbilities
    focusFlat: { focusAbilities: false },
    // cost dice the lowest that match, focus payoffs or not, as before powerPayoffs
    powerPayoffsIgnored: { powerPayoffs: false },
    turnEffectsFlat: { turnEffects: false },
    // the bot chooses its whole first five, ignoring the deck's marks (ffOwn), or takes five
    // at random (ffRandom), to measure BotFFStrategy's choice against the decks' and chance
    ffOwn: { firstFive: 'own' },
    // the first five filled with the cheapest cards, as before firstFiveDice; ffOwnCheapest
    // against ffOwn measures it on decks that mark all of their first five, as the precons do
    ffCheapest: { firstFiveDice: false },
    ffOwnCheapest: { firstFive: 'own', firstFiveDice: false },
    ffRandom: { firstFive: 'random' },
    // ready spells valued as before summonUses: a flat amount, more in round 1
    summonFlat: { summonUses: false },
    // summonUses without the bonus for a use that expires
    noExpiringUse: { expiringUse: 0 },
    // the bot attacks sooner with a valuable unit (3 or more dice), so the opponent's cheaper
    // removal cannot take it before its value is realised: a share of its value is added to the
    // attack when it competes with a card play (BotTurnPolicy.removalRisk). Against default
    // (December 2026): 50% on both benchmarks, and 50% and 51% at a share of 1; bot opponents
    // may not use removal as players do, so it may matter more against people
    attackValuable: { removalRisk: 0.25 },
    // a unit attack that kills its target and leaves the attacker unharmed (an exhausted target,
    // one with no attack, or the phoenixborn guarding) comes before an action that takes the
    // main action, whatever that scores (BotTurnPolicy.chooseFreeAttack), as players take a
    // free kill of a cheap unit first and play their cards on a later turn. freeAttacksSurvive
    // also takes one where the attacker is damaged but survives. Against default (December
    // 2026): 48% over 1200 close Adventuring Party games (a version that left out the guard
    // case, 47%), 49% over the 300 short-test games of that version; agreement with players
    // where they attacked a unit 21% to 39%, overall 43% to 40%: it also attacks where players
    // summon. Not benchmarked: freeAttacksSurvive
    freeAttacks: { freeAttacks: true },
    freeAttacksSurvive: { freeAttacks: 'survives' },
    // the attack planner counts each damage to the opponent's phoenixborn as 2 points of unit
    // value, not 1 (with pbDamageByLife, twice its life value), so an attack on the phoenixborn beats a summon of a unit of similar size.
    // Against default (December 2026): 50% over 1200 Adventuring Party games, 49% over 600
    // Ascendancy games; agreement with the players where they attacked the phoenixborn 20% to
    // 33% (1.5: 28%, 3: 39%), overall unchanged
    pbDamage2: { pbDamageWeight: 2, pbDamageByLife: false, blockCost: false },
    // the attack planner as before pbDamageByLife and blockCost: each phoenixborn damage worth
    // 1, and the defender blocking whenever its blocker survives, trades or is worth less than
    // the damage
    attackFlat: { pbDamageByLife: false, blockCost: false, attackerExhaustion: false },
    // only one of the two
    pbFlat: { pbDamageByLife: false },
    blocksFree: { blockCost: false },
    // the attack planner counts what attacking costs the bot's own units that survive: the
    // damage dealt back to them and their exhaustion (a quarter of the value left, as the board
    // evaluation counts an exhausted unit), and in a unit attack the same cost to a surviving
    // target, so attacks and actions are on one scale
    attackerExhaustion: { attackerExhaustion: true },
    // what attacking costs the bot's surviving units left out, as before default counted it
    // (default counts an attacker's exhaustion only while the opponent has a ready unit that
    // could attack, whether or not it has passed: an attack gives it another turn)
    exhaustionFree: { attackerExhaustion: false },
    // area effects scored as before areaEffects: a flat 1, whatever they would hit
    areaFlat: { areaEffects: false },
    // 'then' steps read only around an area effect, as before thenSteps
    thenFlat: { thenSteps: false },
    // meditate only from the top of the deck, as before meditateFromHand
    deckMeditation: { meditateFromHand: false },
    // a card drawn worth a card in hand (1), as before drawValue
    drawFull: { drawValue: null },
    // alterations judged by their printed stat changes only, as before attachedEffects
    attachedFlat: { attachedEffects: false },
    // dice resolved and dice placed scored as before resolveDice
    resolveFlat: { resolveDice: false },
    // a unit that costs its controller counts against it (BotControllerHarm): the damage its
    // forced abilities, and those of the alterations on it, deal to its own phoenixborn (Blood
    // Puppet, Playtime), over this many rounds, and a unit that cannot block and has no attack
    // (Weeping Spirit) as a place taken on the battlefield. Targets on such a unit are judged
    // the other way round: the bot leaves the opponent's alone and harms its own
    // with playerTargets, the action scorer reads a summon's player target (Summon Blood Puppet,
    // Summon Weeping Spirit): each battlefield tried on a copy of the board, with room checked,
    // and the bot answers the prompt with the best
    // and an ally's summons as it comes into play (Blood Puppeteer's Stitch). With fixedTargets
    // the scorer reads a game action aimed at given cards (Blood Puppet's Self Inflict on itself)
    controllerHarm: { controllerHarm: 2, playerTargets: true, fixedTargets: true },
    // a die target that lowers the bot's own dice (Absorption: prevent 1 damage for each die
    // lowered) is read, with the dice the bot would lower (class before power, no more than
    // the damage pending), each costing a little; the bot's dice prompt then lowers those dice,
    // not basic ones, which cannot go lower
    lowerOwnDice: { lowerOwnDice: true },
    // the board evaluation takes off half the expected cost of the opponent's next attack on the
    // bot's phoenixborn (BotThreat: every ready opposing unit attacking it, the bot blocking as
    // its defence would), so a blocker put out, an attacker killed and a unit lost are also
    // scored by what they do to that threat
    threat: { pbThreat: 0.5 },
    // with controllerHarm: a Blood Puppet goes onto the bot's own battlefield when it needs a
    // chump blocker more than it minds the wounds
    threatHarm: { pbThreat: 0.5, controllerHarm: 2, playerTargets: true, fixedTargets: true },
    // for a burn deck that turns its units' deaths into damage (Jessa Na Ni with Final Cry,
    // Chant of Revenge and Summon Sleeping Widows, as P13 plays it): the board evaluation, the
    // attack planner and the defence count what the bot's death triggers would do when a unit
    // dies (BotDeathTriggers), so it trades, chump blocks and destroys its own units for
    // damage. With other decks it plays as default
    jessaBurn: { deathTriggers: true },
    // a cost is paid with the dice that leave the most of the round's plan payable: the actions
    // the bot wants this round, best first, with the action paid for left out (BotCostDice), so
    // a basic cost takes the die its other cards need least, not the first that matches
    costDice: { planCostDice: true },
    // the main action is chosen by simulation: the scorer's best few main actions are each
    // resolved in a copy of the game rebuilt from its state, the opponent's hand and both
    // decks resampled, and judged by the board evaluation of the result (BotSimulation)
    // dice advantage: while the opponent can still act this round, each ready die the bot holds,
    // up to the opponent's ready dice, is worth this much more (BotEvaluation diceTempo), so it
    // spends its dice on plays that ask the opponent questions or answer theirs, and keeps the
    // rest back, as players spend about a die a turn where bots spend nearly two
    diceTempo: { diceTempo: 0.5 },
    diceTempo1: { diceTempo: 1 },
    diceTempo2: { diceTempo: 2 },
    // dice advantage as an exchange: diceTempo prices the dice the bot holds to answer with,
    // and unitDiceValue counts the dice put into a unit as part of its value, so a strong unit
    // played (a question the opponent must spend dice to answer) keeps its dice as board value,
    // and a cheap answer to an expensive unit gains the difference
    diceAdvantage: { diceTempo: 1, unitDiceValue: 1 },
    simMain: { simulateMain: { candidates: 4, samples: 2, forkProfile: 'default' } },
    // simMain judging the copy at the end of the bot's turn: its side action and the reactions
    // to its turn played out first
    simTurn: {
        simulateMain: { candidates: 4, samples: 2, forkProfile: 'default', horizon: 'turn' }
    }
};

for (const [name, settings] of Object.entries(Experiments)) {
    Profiles[name] = { ...Profiles.default, ...settings, name };
}

function getProfile(name = 'default') {
    const profile = Profiles[name];
    if (!profile) {
        throw new Error(`Unknown bot profile ${name}; known: ${Object.keys(Profiles).join(', ')}`);
    }

    return profile;
}

/**
 * Chooses the profile of a lobby bot, at random by weight, so profiles can be compared in
 * games against people (config botProfiles; the games record the profile each bot played).
 * Names that are not profiles, and weights that are not positive, are left out.
 * @param {Object} [weights] - weights by profile name, e.g. { default: 3, pbFlat: 1 }
 * @param {Function} [random] - returns a number in [0, 1)
 * @returns {string} the profile's name; 'default' when no weight is usable
 */
function chooseProfile(weights, random = Math.random) {
    const usable = Object.entries(weights || {}).filter(
        ([name, weight]) => Profiles[name] && typeof weight === 'number' && weight > 0
    );
    const total = usable.reduce((sum, [, weight]) => sum + weight, 0);
    let pick = random() * total;
    for (const [name, weight] of usable) {
        pick -= weight;
        if (pick < 0) {
            return name;
        }
    }

    return usable.length > 0 ? usable[usable.length - 1][0] : 'default';
}

module.exports = { getProfile, chooseProfile, profileNames: Object.keys(Profiles) };
