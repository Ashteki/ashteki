# Ashteki bot: assessment and roadmap

Started 2026-12-16; simplified 2026-12-17 (the original assessment, architecture plan and first increments are done and in git history; CLAUDE.md describes how the bot works now). Keep it up to date as bot work lands: a row in the progress log, and the Next list.

## Measuring a change

A change sits behind a `BotProfile` setting and is measured head to head against the current default (`botGames.js --bot1 <experiment> --bot2 default`):

1. Short test: `--round-robin --group aparty --decks 6 --repeat 5 --seed 1` (300 games, about a minute).
2. Full: `--round-robin --group aparty --seed 1` (1200 games) and `--round-robin --group ascendancy --repeat 10 --seed 1` (600 games). Runs stop after `--max-minutes` (default 10).

Over 1200 games the margin of error is about 3 points either way, so changes that alter few decisions cannot show. Two measures that need no win-rate run:

- **Pace** (`gamePace.js --bots`): dice spent, meditations, spellboard uses, attacks and the board, round by round, the players' replays against bots on the same decks.
- **Agreement** (`botAgreement.js`): the bot's first step at each replay turn start against the player's, by kind of step, round, plan and player; `--versus <profile>` counts the positions where two profiles choose differently.

Replays: 27 games by top players from a recent constructed competition are in `data/replays/` (ignored by git: the file names hold player names; players are pseudonyms P01 to P15). Each holds the game state at every turn start, ability, attack and battle, with both hands, deck lists, dice and chat. Only turn starts can be compared: there is no snapshot between a step and the next.

## Where the bot stands (2026-12-17)

Bot games last about 4 rounds; the replays average 3.7, so the short games are real, not bots racing. Deck win rates are wide (Adventuring Party: The Witch 91% to The Illusionist 4%): decks whose plan pays off over several rounds (ready spells, Focus, status tokens, allies dying) lose, and ready-spell count correlates -0.47 with win rate. The Garden of Brilliance (1%) may be a card data problem: its cards are in their own unreleased data file.

Against the players on the same decks the bot now spends about 8 of 10 dice a round (players 9), meditates 0.7 times a round (players 1.2), uses its spellboard about as often, and attacks 1.3 times in round 1 (players 2.1). Agreement with the players' first step is 42%. It builds a wider board than players (3.2 units against 1.8 at the end of round 2) without attacking more: **it builds a board it does not convert** (the current task, below).

Why most experiments score 49 to 52%: the bot looks one action ahead, and much of what it values is a constant (effects the scorer cannot read score a flat 1), so a change to one constant moves a handful of decisions.

## Next

**Current: converting battlefield advantage to phoenixborn damage.** See the section below.

1. **Value what the dice buy** (the user's B, 2026-12-17). summonUses is the first step. Still to score: dice-changing cards (Accelerate, Magic Syphon, Rose Gardener), readying exhausted spells (Gates Thrown Open).
2. **Attack and action on one scale.** The attack score (BotAttackPlanner's unit values) and the action score (change to BotEvaluation) are different measures, compared through `attackWeight`.
3. **Scorer coverage:** (a) count, in a benchmark run, the game actions and cards the scorer cannot read, by deck group; (b) readers for the commonest: `then` steps, cancels (`changeEvent`), player targets and choices, status tokens, dice actions; (c) perhaps read the events an action builds (`getEventArray`) instead of action names; (d) per-card hints.
4. **A time horizon in the evaluation:** value ready spells, status-token spells, card draw and an ally's death that feeds a token spell over the rounds left (as summonUses does for summons); race when the opponent is low or the bot loses the long game, build when ahead (Win plans, below).
5. **Ascendancy dice:** value hosted dice in the evaluation; keep a die on its power side when a hosted-die ability wants it; the time, artifice and ceremonial powers.
6. **Unit abilities by what they do** (unitAbilities only counts them): damage prevention in `BotCombat.fight()`, abilities valued with the scorer's readers, drawbacks (Fearful, Bound) counted against the unit, spent abilities discounted.
7. **Evaluation gaps** (from Ashes Game Story, below): units that harm their controller (Blood Puppet, Weeping Spirit) valued as negative; alterations on units (Spark, Ice Buff; Fade Away, Playtime).
8. **Economy:** pin dice the hand can use; a first five (2 or 3 ready spells, a big ally, a flex slot); class dice for raises (the die strategy picks only basic dice).
9. **Agreement, further:** targets of steps, attackers and blocks (from the attack snapshots), first fives.
10. **Leftovers:** the remaining `isBot` branches in the engine (warnings, "may" choices, dice matching) behind BotChoicePolicy; a random-option baseline; prove or drop pbGuardTrades.

## Converting battlefield advantage

(Opened 2026-12-17.) Findings and steps go here.

## Reactions plan

Each player may play one reaction spell a turn. What stops one is its cost:

| Cost | Reaction spells | Stopped by |
| --- | --- | --- |
| A power die of one magic | 27: illusion 6 (Vanish, Shadow Strike, Ensnare...), time 4, charm 4, natural 3 (Ice Trap, Cover...), divine 2; one each of artifice, astral, sympathy, ceremonial; either/or: Sympathy Pain, Strange Copy, Fate Reflection | No ready power die of that magic |
| A class die (a power die also pays) | 11, such as Particle Shield, Flash Strike, Tripwire, Bravery | Lowering that magic's dice to basic |
| Basic dice | 5: Copycat, Consume Soul, Shadowblade, Void Pulse, Rin's Fury | Nothing dice-based |

Built: 1. the bot's own reactions scored (`BotReactionPolicy`), with dice kept back for a reaction spell in hand; 2. the threat model (`BotReactionThreat`); 3. the illusion power scored by the reactions it switches off (experiment `illusion`, no measurable gain: the die is rarely spare).

4. **Play around reactions (open):** discount an attack or play by the expected harm of the opponent's reactions it triggers (test each threat's `when` against the event the bot's action causes: Shadow Strike fires on the bot's attack, Scrap Hound only on its own side's); prefer the risky play once the reaction is used or the power dice are spent, or bait it. The bot's own reactions to its own plays (Scrap Hound, Flock Shepherd) should add to the score of the play that triggers them. Needs matchups where reactions matter: illusion decks (Eye of Oblivion, Blacksand Syndicate), time decks, Ice Trap decks.

## Player advice

Each rule becomes a profile setting, measured against the default.

- **Attack units more than the phoenixborn.** A unit attack hits the unit or makes the phoenixborn guard, using its once-per-round guard. A phoenixborn attack invites chump blocks. Not yet tested as its own setting.
- **Chump block when the blocker is worth less than the damage it stops** (built: chumpBlocks). Players often hold back an attack while chump blockers stand, and clear them first.
- **Clear chump blockers before the big swing**, with a side action where possible (the natural die power, a damage card), or a small attack this turn and the big one next (built in part: the planner values clearing a blocker; the natural power clears a 1-life blocker).
- **The phoenixborn guards only a valuable unit**, or one that trades well next turn (pbGuardTrades, unproven).
- **Meditating costs little; spend all your dice each round** (built: meditateForRound). Passing first is strong only when you have spent more dice than your opponent and they have no main actions left.
- **Frog up.** A natural die on its power side is always useful, for its 1 damage to a unit.
- **Attack sooner with valuable units** (user), before cheap removal takes them (experiment attackValuable, no gain against bots, which may not use removal as players do). Cheap swarms are exposed to area damage (Mist Typhoon, 100 Blades, Nature's Wrath): not built; needs a model of the opponent's area damage, like `BotReactionThreat`.
- **Removal** often needs its condition set up first: Fester after a frog ping, Farewell with X matching the unit's life (the bot pays X with one die). A phoenixborn with a small battlefield clears its own exhausted units (Self Sacrifice, Fear). The bot does neither: it scores one action at a time.
- **No mulligans; the prepare-phase discard is rarely worth it** (meditate the card instead), except for decks that bring a card type back from the discard pile.

## Win plans

| Plan | How it wins | Its units | What the bot should do |
| --- | --- | --- | --- |
| Battlefield | Wins fights, then unit attacks reach the phoenixborn | Many, the main threat | Trade well, attack units first, keep attackers alive |
| Burn | Direct damage to the phoenixborn (Molten Gold, Fire Archer) | Enough to block | Spend dice on phoenixborn damage; block and guard to survive |
| Fatigue | The opponent's deck runs out (Abundance, Orchid Dove) | Few, defensive | Make the opponent draw; hold off the battlefield |

The bot plays every deck as a battlefield deck. In the replays (`winPlans.js`, from the chat log): 18 battlefield wins, 3 burn, 6 mixed, none by fatigue. Burn comes from a few cards, mostly triggered by units dying (Jessa Na Ni's ability, Final Cry, Chant of Revenge, Sympathy Pain, Fire Archer; for Astrea Frost Bite, Mark of the Goddess, Eternity Flame), so a burn deck trades units to deal damage. P13 (Jessa Na Ni, the burn specialist) won 5 of 6, 64% of their damage as burn; P09 played Jessa too, 93% burn, and lost both games to battlefield. A deck's plan can be read from its own list; the opponent's only from what it has played (except in precon formats). Facing burn, pressure early; facing mill, avoid drawing extra cards.

## Ashes Game Story

[Ashes Game Story](https://schmendrix.github.io/Ashes-game-story/) ([source](https://github.com/schmendrix/Ashes-game-story)) charts a game from its chat log or replay: health, dice advantage (ready dice), battlefield value (dice cost of units, with hand-set values for conjurations, Blood Puppet and Weeping Spirit -1, Spark +1, Fade Away and Playtime -1), their sum as material, and state labels from who leads on dice and battlefield ("Unrealized Advantage": dice lead, even board; "Committed Advantage": board lead, even dice). Taken: the evaluation gaps (Next, item 7), and material as a replay measure (below).

## Progress log

Benchmark results are the experiment's wins against the default of the time. Before 2026-12-17 the first benchmark was a file of 8 early precons ("precon games"), dropped because many are not effective decks.

| Date | Change | Result |
| --- | --- | --- |
| 2026-12-17 | summonUses on in default (6fb9d3007, the user's choice); summonFlat and noExpiringUse kept as experiments; bot specs hold both copies of a conjuration in archives | Agreement 42%. 2201 specs |
| 2026-12-17 | Experiment attackValuable (6fb9d3007): when an attack competes with a card play, add 0.25 of the value of its most valuable unit (3+ dice to bring out) | 50% / 51%; no gain |
| 2026-12-17 | Experiment summonUses (351417613): a summon spell set out is worth its uses over the rounds likely left (4 expected; one a round, up to the conjurations in archives), each half the conjuration's value less its dice; +1 for using an exhausting spellboard ability | Agreement 38% to 42% (spell uses 31% to 57%, allies 77% to 54%). 51% / 51%. Spellboard uses 2.1 to 2.4–2.9 a round (players 2.5–3.2) |
| 2026-12-17 | Experiment dicePowersMore (f4db91ae5): with a spare die, charm, divine, astral and sympathy powers (flat 1), natural before cards | 50% / 49%. Powers used 0.5 to 0.8–1.1 a round (players 0.9–1.1). Not on |
| 2026-12-17 | meditateForRound on in default (631de30c1): meditate at turn start when one or two power sides let the ready dice pay for more of the round's wanted actions, by margin 3 | 58% / 50%. Meditation agreement 5% to 42%. Dice spent 8.2 / 8.9 / 7.5 (players 9.4 / 9.0 / 7.5) |
| 2026-12-17 | attackWeight on in default (fd48d6851): the best attack competes with the best main-action play | 53% / 51%. Attack agreement 13–16% to 26–29%. Round-1 attacks 0.9 to 1.3 (players 2.1) |
| 2026-12-17 | Agreement measure (bb507db08): `ReplayPosition`, `ReplayAgreement`, `botAgreement.js`. Farewell bug fixed | 1578 turn starts, 38% kind agreement; lowest on meditate (5%), die powers (5%), attacks (13–16%) |
| 2026-12-17 | Win plans (3d08f2ade): `WinPlan.js`, `winPlans.js`; ReplayFile pseudonymises spectators and chat text | 18 battlefield, 3 burn, 6 mixed |
| 2026-12-17 | Dice economy fixes (9b1e9e8be): `CardAction.meetsRequirements` passes ignored requirements on (the bot can meditate for spellboard abilities); action spells with no target to choose are playable. Experiment meditateMore | Dice spent 7.0 / 7.6 / 6.7 to 7.7 / 8.1 / 8.0. 51% / 51%; meditateMore 51% / 50%, not on |
| 2026-12-17 | Replays against the bot (9b1e9e8be): `ReplayFile`, `GamePace`, `gamePace.js --bots` | Biggest gap: the bot left 2–3 dice unspent a round and hardly meditated |
| 2026-12-17 | Experiment unitAbilities (9b1e9e8be): a flat value per unit ability. Benchmarks moved to Adventuring Party and Ascendancy | 51% / 49%; not on |
| 2026-12-16 | Reactions plan steps 1–3 (87c6fca90, 9821bd994, 5990ab9b8): scored reactions and dice kept back (on in default), threat model, experiment illusion | ~50% throughout |
| 2026-12-16 | Phase 2 step 5 (1ec3a239c): BotEvaluation and BotActionScorer; actions not worth their costs skipped | 56% aparty, 59% precons; 79% against baseline |
| 2026-12-16 | Phase 2 step 4 (615fa9da9): BotAttackPlanner, chump blocks, natural power | 54% aparty |
| 2026-12-16 | Phase 2 step 3 (611d4befa): meditate for needed dice sides; armor in fights | 61% aparty |
| 2026-12-16 | Phase 2 step 2 (494e6f699): ranked ability targets, phoenixborn abilities | 62% aparty |
| 2026-12-16 | Phase 2 step 1 (05c7a1306): profiles, BotCombat, smart defence | 54% against baseline |
| 2026-12-16 | Runner and benchmarks (e5fd849ad, 7ca812ba6); bot turns in ActionWindow (b2bfed9ba); BotController (21a28f002) | All games finish |
