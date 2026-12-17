# Ashteki bot: assessment and roadmap

Started 2026-12-16. Moved here from a Claude Doc on 2026-12-17; keep it up to date as bot work lands (a row in the progress log, and the "Next" list).

## Summary

The bot keeps its current core (choosing among the engine's legal actions) but changes how it connects to the engine. A single `BotController` will answer every prompt the bot faces, the same way a human does. A policy will score each option against an evaluation of the board.

The work runs in four phases:

1. **Measurement:** a headless bot-vs-bot runner.
2. **Prompt controller:** the bot makes every one of its own decisions.
3. **Generic play:** broadly sensible choices for any deck.
4. **Tailoring:** profiles per phoenixborn or deck, tuned by self-play.

## Current implementation

The core idea is sound, but bot decisions are spread across the engine and many of them are made by the human player.

### What works

- `BotPlayer.getAllActions()` asks the engine for legal actions (`card.getLegalActions`). `BotBrain` weighs them and `BotTurn` takes the best. The bot cannot make illegal moves, and the rules are never duplicated.
- Each kind of decision has its own strategy object: first five, dice prompts, card targets, defence.
- Bot specs exist in `test/server/bot/`.

### What limits it

**Decisions are hard-coded in the engine.** Each kind of prompt has its own `isBot` branch, so every new prompt type needs an engine edit:

| Where | What the bot does |
| --- | --- |
| `baseability.js` | Cancels on any warning |
| `ThenAbility.js` | Always says yes to a "may" |
| `triggeredabilitywindow.js` | Takes the first reaction offered |
| `Costs/dicecost.js` | Auto-matches dice, basics included |
| `AbilityTargetCard.js` | Random target, or highest attack + life |
| `PlayableObject.botTarget` | Fixed rule for where upgrades go |

**Unhandled prompts go to the human.** `game.promptForSelect`, `promptForDieSelect` and `ChooseGameAction` send a dummy player's choices to its opponent as "CHIMERA CHOICE". `bot-choices.spec.js` asserts this: when Generosity is played, the human chooses for the bot.

**There is no judgement of the board.** Action weights are 0 or 1, plus a card-type bonus in round 1.

**Turn logic is fixed.**

- `BotTurn` considers an action twice, and attacks only when nothing else is playable.
- Attacks always target the phoenixborn, with the leftmost unit that can attack.
- The bot never meditates, never discards at end of round, and keeps the default dice pins.
- It guards on a d12 roll of 9 or more, a rule copied from the Chimera.

## Proposed architecture

The bot answers the same prompts a human sees, through the same input calls. The engine lists the choices; the policy picks one.

```mermaid
flowchart LR
    engine["Game engine<br/>runs the pipeline,<br/>stops at a prompt"] --> prompt["Prompt for bot<br/>buttons, selectable<br/>cards and dice"]
    prompt --> controller["BotController<br/>lists the options,<br/>sends the answer"]
    controller <--> policy["Policy<br/>scores each option<br/>by board + profile"]
    controller -- "answers via menuButton, cardClicked or dieClicked" --> engine
```

- **Turns:** the bot takes its turn from the normal `ActionWindow`, so its legal moves match a human's, including side actions, meditate, pass and attack.
- **One controller:** whenever `game.continue()` stops on a prompt waiting for the bot, `BotController` reads it (buttons, `promptState` selectable cards and dice, the source card and its game actions) and answers.
- **Policy:** scores each option against a board evaluation, weighted by a profile. The profile is generic at first and tailored per deck in Phase 3.
- **Coverage:** any prompt gets at least a fallback answer, so every card works from the start. The `isBot` branches in the engine are removed one at a time.

Search (minimax, Monte Carlo tree search) is out of scope for now. It needs a cheap way to copy or roll back the game, and this engine's state is full of closures and queued steps.

## Roadmap

Phases 0 and 1 come first: heuristics built on the current `isBot` branches would need rewriting once the controller exists.

### Phase 0: Measurement

- A headless runner plays N bot-vs-bot games. This needs two bot players in one game; `game.isBot` currently assumes a single dummy.
- It reports games finished, stalls (a prompt the bot never answered), errors, win rate and game length.
- The bot posts a short reason for each choice in chat, for example "Attack Rose Fire Dancer: kills it, attacker survives".
- Baselines: the current bot, and a bot that picks a random legal option.

**Done when:** a run of 100 games finishes with stalls and errors counted.

### Phase 1: Prompt controller

- `BotController` gives a default answer to every prompt type: menu, card select, die select, options, damage allocation, defenders, pin, discard, meditate.
- It decides "good for me or bad for me" from the effect: damage, destroy or exhaust aims at the opponent; heal, buff or unexhaust aims at the bot's own cards.
- The existing strategies move behind the controller. The `isBot` branches and the "CHIMERA CHOICE" route for bots are removed.
- `bot-choices.spec.js` changes so the bot makes its own Generosity choices.

**Done when:** no prompt in a 100-game run is answered by the human or left unanswered.

### Phase 2: Generic sensible play

- **Board evaluation:** phoenixborn life (weighted more heavily near zero), units' attack and life, cards in hand, usable dice, spellboard and conjurations, exhausted units and dice.
- **Action scoring:** estimate each action's change to the evaluation. Don't spend dice on low-value plays; pass when nothing is worth doing.
- **Combat:** choose attackers and target by expected trades. Attack a unit when it dies and the attacker survives; attack the phoenixborn when damage gets through. Block or guard when the defender survives, the trade favours the bot, or the hit would be lethal.
- **Economy:** pin dice the hand can use, meditate when dice are short and cards are dead, choose a first five for magic coverage and an affordable round 1.
- **Exceptions:** small bot hints keyed by card stub where generic rules misjudge a card, following the existing `targetPriority` and `botTarget` pattern.

**Done when:** it clearly beats both Phase 0 baselines over a few hundred games.

### Phase 3: Tailoring to a phoenixborn or deck

- Evaluation weights become a **profile**: aggression (rush versus board control), the value of units, card draw and dice fixing, and when to block or guard.
- A default profile is derived from deck makeup: counts of damage spells, allies and conjurations, and the magics used.
- Hand-written profiles for each precon: rules for the phoenixborn's own ability and opening first fives.
- Profile weights are tuned by bot-vs-bot play with the Phase 0 runner, starting with simple hill-climbing on win rate against a fixed field.

### Later: lookahead

A one-move or one-attack lookahead becomes possible once the game can be copied cheaply. That is a large engine change, worth it only when the heuristic bot reaches its limits.

## First increments

The first increment gives the bot its own choices inside card effects. It leaves `BotTurn` in place for now.

- [x] **Increment 1: controller for menus and card or die selection.** After `game.continue()` stops, if the bot has an active prompt, `BotController` answers it through `menuButton`, `cardClicked` or `dieClicked`, then continues. Bots stop handing `promptForSelect`, `promptForDieSelect` and `ChooseGameAction` choices to the human; Chimera and Dragonborn games keep that behaviour. A guard caps answers per continue so a bad answer cannot loop forever.
- [x] **Increment 2: bot turns through ****`ActionWindow`****.** The bot takes its main turn from the same prompt a human sees (play or use a card, Attack, Meditate, End Turn), with `BotBrain` choosing among them. `BotTurn` is retired.
- [x] **Increment 3: headless bot-vs-bot runner.** A script that plays N games between two bots and prints finished games, stalls, errors and win rate.

### Why small changes show no gain (2026-12-17)

The last several experiments (unitDice, pbGuardTrades, illusion, unitAbilities) each scored 49 to 52% against default. The deck results point at the cause.

**Decks that win over several rounds lose.** The Adventuring Party decks were built to play each other, yet in the bot's hands they range from 91% (The Witch) to 4% (The Illusionist), and seven win under 25%. Ascendancy is as wide: The Sentinels of Skies 95%, The Garden of Brilliance 1%. Across the 25 Adventuring Party decks (1200 games, unitAbilities against default), win rate against deck makeup:

| Deck makeup | Correlation with win rate |
| --- | --- |
| Ready spells | -0.47 |
| Allies | 0.16 |
| Reaction spells | 0.15 |
| Action spells | 0.03 |
| Average ally attack | 0.01 |

| Deck | Win rate | What it relies on |
| --- | --- | --- |
| The Illusionist | 4% | 12 ready spells: Dream Fracture and Keepsake (dice lowering), Chant of Erosion (status tokens), Focus summons |
| The Dreadlord | 11% | Allies dying: Summon Fallen, Chant of Revenge |
| The Druid | 13% | Focus summons (3 Summon Wishing Wing) |
| The Crusader | 15% | 14 allies, but Summon Fallen grows as they die |
| The Monk | 19% | 11 ready spells: Concentration, Small Sacrifice, Focus summons |
| The Warlock | 24% | 9 ready spells: Focus summons, Guilt Link |

The winners (The Witch, The Warden, The Warrior, The Assassin, The Samurai) put units on the board early and attack. So the dividing line is less battlefield or not than now or later: decks whose plan pays off over several rounds, through the spellboard, Focus, status tokens or allies dying, lose.

**Why the experiments do not register:**

1. **Games are short, so tempo decides most of them.** Bot games end in about 4 rounds. Correction (2026-12-17): this is not the bots racing unnaturally. 27 replays of top players from a recent constructed competition average 3.7 rounds (most 3 or 4, the longest 9), so real games are this short too. What the bot lacks is not a longer game but the judgement of how to get value from a spellboard within 3 or 4 rounds, which top players do with the same decks' kind of cards.
2. **The bot looks one action ahead, and much of what it sees is a constant.** It plays the single action that most improves the board evaluation now. A ready spell is worth a flat 2 and a Focus copy a flat 1, whatever they do; effects the scorer cannot read (status tokens, dice lowering, most "after X" triggers) score a flat 1. The cards that separate the decks are judged by constants, so a change to one constant moves a handful of decisions.
3. **The benchmark cannot see small effects.** Over 1200 games the margin of error is about 3 points either way. A change that alters a few percent of decisions cannot show, even if it is an improvement.

**What to tackle, in order:**

1. **Measurement first.** A decision-difference counter, so a change that alters too few decisions to register is found without a benchmark, and the scorer-coverage counter (item 2a), to see which effects the scorer guesses at and how often they come up per deck.
2. **A time horizon in the evaluation.** Value a ready spell by what it will do over the rounds left, and the same for Focus copies, spells that collect status tokens, card draw, and an ally's death when it feeds a token spell. Add a sense of the game state: race when the opponent is low or the bot is losing the long game, build when it is ahead or its deck is the slower one (the Win plans below, Phase 3). The smaller valuation changes are unlikely to count until this is in.
3. **Dice economy, found from the replays (2026-12-17).** Against top players on the same decks, the bot meditates about 0.2 times a round to their 1.2, and leaves 2 or 3 of its 10 dice unspent each round where they spend 9. So it uses its spellboard less (1.8 to 2.1 ability uses a round against 3), summons fewer conjurations, uses fewer die powers and attacks less in round 1. Each round the bot plays with about a quarter fewer dice than a player would: this may outweigh any valuation change, and is measurable directly (dice spent and meditations by round, `gamePace.js --bots`), without a win-rate run. First pass (same day): two bugs explained much of it. Card actions ignored "ignore the dice cost" (`CardAction.meetsRequirements` did not pass it on), so the bot never meditated to pay for a spellboard ability such as a summon, which is what players meditate for most. And BotBrain ruled out every action spell with no target to choose (Kneel, Generosity, Gates Thrown Open, Brilliant Display), so the bot never played them. With both fixed, and meditating for a better action as well as when nothing is affordable (`meditateMore`), dice spent rose from 7.0 / 7.6 / 6.7 to 8.0 / 8.5 / 8.0 a round and meditations from 0.2 to 0.7. The win rate did not move (see the progress log). So spending the dice is not enough by itself: what they buy matters, and so may the one gap left, round-1 attacks.
4. **A real-world reference (optional).** Deck win rates from human games, if the production database has them, would separate weak decks from decks the bot plays badly.

Replays: 27 games by top players from a recent competition are in `data/replays/` (ignored by git: the file names hold player names). Each `.ashteki` file is a zip of one `.replay` JSON file, as the Matches page exports them: the game state from every viewpoint at each turn start, ability, attack declared, defenders declared and battle resolved (130 to 475 snapshots a game), with both hands, deck lists, first fives, dice history and chat. They are constructed decks, not precons. Uses: agreement between the bot's choices and the players' at the same positions, pace (dice spent, spells set out and attacks by round), and first fives.

To check: The Garden of Brilliance (1%) has no cards in `all-cards.json` (they are among the unreleased cards in their own data file), so its result may be about card data, not the bot.

### Next

**Most important next (decided 2026-12-17, after the dice economy pass):** in this order.

- **A. Round-1 attacks.** Players attack about 2.1 times in round 1, the bot about 1.0 (`gamePace.js --bots`). Found by the agreement measure: the bot considered attacking only once no action scored above nothing. **Done (2026-12-17, attackWeight; progress log):** an attack now competes with the actions that take the main action, and the bot attacks 1.3 times in round 1. Meditation followed (meditateForRound, same day; progress log), then die powers (the experiment dicePowersMore: the bot uses them as often as players, with no gain in wins). Still open: and the attack score is a different measure from the action score (the planner's unit values against the evaluation's change), which a common scale would fix.
- **B. Value what the dice buy.** First step (2026-12-17, summonUses, on in default at the user's choice; progress log): summon spells valued by their uses over the rounds left; the bot now uses its spellboard about as often as players, with wins up only 1 point (not yet clear of noise). It now ends rounds with more units than players (3.2 against 1.8 in round 2) without attacking more: it builds a board it does not convert. The bot now spends about 8 dice a round, but winning did not change. Score the dice-economy cards the scorer cannot read: changing dice (Accelerate, Magic Syphon, Rose Gardener), readying exhausted spells (Gates Thrown Open), and the use of the spellboard abilities that extra dice pay for (item 2).
- **C. Bot-against-player agreement** (item 10): how often the bot makes the choice a top player made at the same position in a replay. It may show changes that a bot-against-bot win rate cannot. The user chose this as the next route (2026-12-17). Read each player's choices with their win plan in mind (`winPlans.js`, Win plans below): a burn player's choices (P13 above all, known for burn decks) aim at the phoenixborn, not at winning fights, so agreement should be counted by plan as well as by kind of decision. **First version built (2026-12-17, `node server/scripts/botAgreement.js`; progress log).** It pointed straight at A: at the turn starts where a player attacked, the bot attacked at 13 to 16%, because `BotTurnPolicy.chooseTurnStep` only considered an attack when no action scored above nothing, so it played an ally or used a spell first (fixed by attackWeight, which doubled that agreement). The same order explained meditation (5% agreement: the bot meditated only for an action it could not afford; fixed by meditateForRound, now 42%) and die powers (5%, still open). Overall agreement stays near 39% whatever the attack weight (1, 2 or 3): each gain on attacks costs some on card plays, so agreement guides a change but cannot choose its size; the benchmarks do that.

Next, from the assessment above: build the decision-difference counter and the scorer-coverage counter (item 2a), then give the evaluation a time horizon. The Reactions plan has steps 1 to 3 built; step 4 (play around reactions) waits on the time horizon too. Earlier note: Action scoring landed in step 5. Next: try a unit's dice cost where the bot picks removal targets and blocks (it only feeds the action scorer so far, which made no difference), then the economy items. In the Reactions plan, steps 1 to 3 are built; step 4 (play around reactions) is next.

1. **Board evaluation and action scoring:** done in step 5. Still open: pass first only when ahead on dice spent, and read more effects (then chains, player targets, ally abilities beyond a flat bonus).
2. **Scorer coverage:** the scorer matches game actions by name and scores anything else as unknown (a flat +1), so many effects are not judged. In order: (a) count, in a benchmark run, the game actions and cards the scorer cannot read, ranked by how often they come up per deck group; (b) readers for the most common: follow-on `then` steps, cancels (`changeEvent`: worth the opposite of the cancelled ability, scored from the opponent’s side, which the threat model also needs), player targets and choices, status tokens and dice actions (raise, lower, attach, exhaust); (c) try reading the events an action builds (`getEventArray`: damage dealt, card destroyed, die changed) instead of action names, kept only if the counter shows it covers more; (d) per-card hints where generic reading misjudges. Simulating on a copy of the game stays under Later: lookahead.
3. **Economy:** pin dice the hand can use, choose a first five (2 or 3 ready spells, a big ally, a flex slot).
4. **Ascendancy decks (soon):** these rely on dice powers and dice hosted on cards to trigger abilities. A first round robin of the 6 precons all finished, but the bot uses only the natural die power: the artifice, astral and illusion powers are never used, and the board evaluation ignores dice on cards. Steps: let the bot use those powers (where to host an artifice or astral die, which opposing dice to lower), value hosted dice in the evaluation, keep a die on its power side when a hosted-die ability or a power wants it, then add an Ascendancy group to the benchmarks. Class dice for raises (below) matters more for these decks.
5. **Class dice for raises:** the die strategy picks only basic dice.
6. **Unproven advice:** prove or drop pbGuardTrades; test attacking units over the phoenixborn as its own setting.
7. **Random-option baseline:** Phase 2 is done when the bot beats it as well as the first bot; it has not been built.
8. **Phase 1 leftovers:** move the remaining isBot branches (warnings, "may" choices, reactions, dice matching) behind BotChoicePolicy; the reaction threat model builds on this.
9. **Value what a unit's abilities do:** the unitAbilities profile only counts a unit's abilities (`abilityCount` in `BotCombat.js`: actions, reactions and interrupts, persistent effects), each worth a flat amount. Each keyword the unit has (overkill, terrifying, ...) counts once however it got it, and the keyword abilities every unit carries count only through that. It leaves out abilities that trigger as the card enters play (marked by `entersPlay()` in `Card.js`) and those that only work outside play, such as Swift Messenger's from hand. Drawbacks such as Fearful count as abilities too. More accurate: (a) put damage prevention and armor-like effects into the fight estimates (`fight()` in `BotCombat.js`), so a unit that survives the hit is treated as surviving; (b) value a unit by its abilities' effects, reusing the action scorer's readers (a once-per-turn action worth what it predicts, a persistent effect by what it changes, a destroyed trigger as value the unit gives back when it dies); (c) count drawbacks (Fearful, Bound, cannot block) against the unit, not for it; (d) value a unit's ability by what it can still do (an exhausted action, a spent once-per-round effect).
10. **Replays (started 2026-12-17):** `server/scripts/gamePace.js` compares the players' pace in the replays with the bots' on the same decks (`ReplayFile`, `GamePace`, `BotGameRunner` onSnapshot). The agreement measure is built (`ReplayPosition`, `ReplayAgreement`, `server/scripts/botAgreement.js`): the bot's first step at each turn start against the player's, by kind of step, round, plan and player. Still open: decisions inside a turn (only turn starts are compared: the replays hold no snapshot between a step and the next), targets of the steps (which unit an ally's ability or a spell hits), attackers and blocks (the replays' attack snapshots could give these), and the first five.
11. **From Ashes Game Story (see that section below):** (a) value units that harm their controller as negative in `BotEvaluation` (Blood Puppet, Weeping Spirit; their summons put them on the opponent's battlefield), with tests; (b) value alterations on units (Spark, Ice Buff for the unit's controller; Fade Away, Playtime against it), which the evaluation ignores today; (c) a material figure in `GamePace` (ready dice plus the dice cost of units in play, per player at the end of each turn pair and round) and the tool's state labels, to see how material relates to winning in the replays and whether the bot falls behind on material or fails to convert a lead.

### Reactions plan

Each player may play one reaction spell a turn (`limitedPlayed`, reset each turn). The dice a reaction spell costs decide what can stop it. The illusion power (lower up to 2 opposing dice by one level) only stops power-cost spells, and only by taking away the opponent’s last ready power die of that magic.

| Cost | Reaction spells | Stopped by |
| --- | --- | --- |
| A power die of one magic | 27: illusion 6 (Vanish, Shadow Strike, Ensnare...), time 4, charm 4, natural 3 (Ice Trap, Cover...), divine 2; one each of artifice, astral, sympathy, ceremonial; either/or: Sympathy Pain, Strange Copy, Fate Reflection | No ready power die of that magic |
| A class die (a power die also pays) | 11, such as Particle Shield, Flash Strike, Tripwire, Bravery | Lowering that magic’s dice to basic |
| Basic dice | 5: Copycat, Consume Soul, Shadowblade, Void Pulse, Rin’s Fury | Nothing dice-based |

Reactions printed on cards in play have their own costs (Jessa Na Ni’s Screams of the Departed costs a basic die). Today the bot plays the first reaction offered (`triggeredabilitywindow.js`), matches dice for costs without keeping any back, and does not model the opponent’s reactions.

1. **Its own reactions**** (done in 87c6fca90; the scorer still cannot read changeEvent cancels and redirects, then steps, or status and dice actions)****:** `BotChoicePolicy` decides whether to play a reaction and which, scored by the action scorer, instead of taking the first. Paying other costs, the bot keeps back a die that pays for a reaction it holds.
2. **Threat model (****done in 9821bd994; ****`BotReactionThreat`****):** the reactions the opponent could play now: those on its cards in play (costs read from the engine), plus reaction spells its ready dice can pay. Allow for whether its reaction was already used this turn and whether it has cards in hand. Candidates: the precon list minus cards seen, in precon formats; otherwise every reaction spell of the magics in its dice pool. Each threat records its trigger (attack declared, unit destroyed, damage to the phoenixborn), read from the abilities’ `when` by creating card instances.
3. **Illusion power:** scored by the expected harm of the reactions it switches off; the policy picks which dice to lower. The same scoring can value lowering dice the opponent needs for main plays. Built in 5990ab9b8 behind the illusion profile; no measurable gain, because the die is rarely spare and reactions are rarely stopped. Valuing the dice the opponent needs for main plays, and lowering before the play that a reaction would answer, are the next things to try.
4. **Play around reactions:** discount an attack or play by the expected harm of the reactions it triggers; prefer the risky play once the reaction is used or the power dice are spent, or bait it with a cheaper play.

A reaction to a player’s own action is usually good for that player, so it is part of that action’s value, not a threat to play around. For the opponent’s reactions, step 4 tests each threat’s `when` condition against the event the bot’s own action would cause, and keeps only those that fire on it (Shadow Strike fires on the bot’s attack; Scrap Hound and Galewind Hawk only on their own side’s). Reactions to the opponent’s own actions belong in the estimate of those actions instead (the bot’s defence against an attack with Galewind Hawk in play). The bot’s own reactions to its own plays (Scrap Hound, Flock Shepherd) should add to the score of the attack or play that triggers them; that belongs with scorer coverage and step 4.

Step 1 is measured on the existing benchmarks. Steps 2 to 4 need matchups where reactions matter: illusion decks (Eye of Oblivion, Blacksand Syndicate), time decks and Ice Trap decks.

### Progress log

| Date | Change | Result |
| --- | --- | --- |
| 2026-12-17 | summonUses turned on in default (6fb9d3007; the user's choice, on the agreement and pace results and a small lean in wins); the flat valuation is the experiment summonFlat, and noExpiringUse drops the expiring-use bonus. Bot specs whose decks had fewer conjurations in archives than a deck holds now have both copies, as a summon spell is worth its uses | Agreement with the players 42% for default. 2201 specs pass |
| 2026-12-17 | Attacking sooner with valuable units (experiment attackValuable, removalRisk 0.25, not in default, 6fb9d3007; prompted by the user: players attack sooner with valuable units so cheap removal cannot take them first). When an attack competes with a card play (attackBefore), a share of the value of its most valuable unit is added, if that unit took 3 or more dice to bring into play | Against the default before summonUses: 50% over 1200 Adventuring Party games, 50% over 600 Ascendancy games; with summonUses, 52% and 51% (as summonUses alone). At a share of 1, against the new default: 50% and 51%, agreement 42% to 41%. First steps change at 2% (4% at 1). No gain: bot opponents may not take valuable units with cheap removal as players do, so the benchmarks cannot reward guarding against it |
| 2026-12-17 | Summon spells as repeatable actions (experiments summonUses and summonUsesOnly, not in default, 351417613; prompted by the user: summon spells are often a deck's core, and repeatable actions on top of the hand's). A summon spell set out is worth its uses over the rounds likely left (4 rounds expected, at least 1 left; one use a round, no more than the copies of the conjuration in archives), each use worth the conjuration's attack, life and abilities less the dice it costs, half counted; this replaces the flat 2 in round 1 and half the conjuration's value. A conjuration's abilities now count when it is summoned, as an ally's do when played. summonUses also adds 1 for using a spellboard ability that exhausts its card (`isExhaust` on the exhaust cost), as a use not taken this round is lost while a card in hand keeps | Agreement with the players: 38% to 42% (the highest yet); at the 402 turn starts where a player used a spell, 31% to 57%, while playing an ally fell from 77% to 54%. Without the expiring-use bonus: 40%, spells 44%, allies 63%. Wins against default: 51% over 1200 Adventuring Party games (54% in close matchups) and 51% over 600 Ascendancy games; summonUsesOnly 51% (57%) and 51%. 2459 of 4800 games over the four runs (51.2%): a small gain, not yet clear of noise. Bot games on the replays' decks: spellboard abilities used per round 2.1 / 2.3 / 2.3 to 2.4 / 2.9 / 2.8 (players 3.2 / 3.0 / 2.5), conjurations 2.4 / 2.2 / 2.1 to 2.7 / 3.0 / 2.5 (players 3.0 / 3.2 / 2.8). 2201 specs pass |
| 2026-12-17 | More dice powers (experiment dicePowersMore, not in default; f4db91ae5): with a spare die (one no affordable action needs), the bot uses the charm (on the opposing unit with the most attack), divine, astral and sympathy powers, each worth a flat 1 less the ready die, and the natural power before its cards, worth the unit it destroys. The choice policy now reads a die an attach action places: charm harms the unit, the others help it (their targets were chosen at random). Found with the agreement measure: at the 80 turn starts where a player began with a die power, 42 were of magics the bot never used (powerDice offered only natural and illusion); across whole turns players used artifice 34 times, astral 31, charm 17, time 15. Time, artifice and ceremonial are left out (they depend on the cards they serve, or cost the phoenixborn a damage). A hosted die goes back to the pool at the round's end, so a charm or divine die lasts only the rest of the round | Against default: 50% over 1200 Adventuring Party games (52% in close matchups), 49% over 600 Ascendancy games; all finished. Die powers used per round in bot games on the replays' decks 0.6 / 0.5 / 0.5 to 1.1 / 0.8 / 0.7 (players 0.9 / 0.9 / 1.1), dice spent in round 1 8.2 to 8.6. First steps change at 1% of the positions (the powers are side actions, mostly used after the main action). No gain: a flat value cannot tell when an attack point matters this round. Not turned on. 2198 specs pass |
| 2026-12-17 | Meditating for the round (meditateForRound, margin 3, on in default; 631de30c1): at the start of its turn the bot meditates when turning one or two dice to their power side lets its ready dice pay for more of the actions it wants, counted together best first (`BotMeditation.planForRound`), by more than the margin. Found with the agreement measure: of 111 turns a player began by meditating, 41 paid for a play they could not afford yet, and 46 came before a play they could already afford (setting up the round's dice); the bot meditated only when it could afford nothing. The old behaviour is the experiment meditateLate | Against the old behaviour: 58% over 1200 Adventuring Party games (73% in close matchups, 138/188), 50% over 600 Ascendancy games; margin 1 scored 57% (69%) and 51%, margin 5 55% (63%) and 50%. All games finished. Agreement on meditating 5% to 42% (margin 1: 53%, but the bot then meditated at about 20% of the positions where players did something else); overall 38%. Bot games on the replays' decks: dice spent per round 7.7 / 8.4 / 6.5 to 8.2 / 8.9 / 7.5 (players 9.4 / 9.0 / 7.5), meditations 0.5 to 0.7 or 0.8 (players 1.1 to 1.3), ready spell abilities used 2.1 to 2.3 (players 2.5 to 3.2). 2194 specs pass |
| 2026-12-17 | Attacks compete with card plays (attackWeight, on in default; fd48d6851): `BotTurnPolicy.attackBefore` compares the best attack (BotAttackPlanner's score times attackWeight) with the best action that takes the main action, and attacks first when it scores at least as much; actions that leave the main action, such as a die power that clears a blocker, still come first. Before, the bot attacked only once nothing else scored above nothing. The old order is the experiment attackLate. Found with the agreement measure | Against the old order: 53% over 1200 Adventuring Party games (63% in close matchups, 78/124), 51% over 600 Ascendancy games (56%, 45/80); with weight 2: 52% (53%) and 53% (75%, 30/40). All games finished, no stalls or errors. Agreement with the players: attacking a unit 13% to 26%, attacking the phoenixborn 16% to 29%, overall 38% to 39% (weight 2: 35% and 42%; card plays fall as much). Round-1 attacks in bot games on the replays' decks 0.9 to 1.3 (players 2.1), round 2 1.5 to 2.4 (players 2.1). 2193 specs pass |
| 2026-12-17 | Bot-against-player agreement, first version (bb507db08): `ReplayPosition` rebuilds a replay's turn start in the engine (a new game with the replay's decks, played to the first action window with both players as bots, then every card, token, alteration and die moved where the snapshot has it, with the round, the round's first player and the actions left); `ReplayAgreement` reads the player's first step of the turn from the card log and asks `BotTurnPolicy` for the bot's, without taking it; `server/scripts/botAgreement.js` reports agreement by the player's kind of step, round, plan (the damage they dealt) and player, and with `--versus <profile>` counts the positions where two profiles choose differently (the decision-difference counter of item 1 under "What to tackle"). Lost in the rebuild: lasting effects (28 in all the positions, mostly Protected from Summon Prism Tetra), cards under other cards (a snapshot leaves out a mount's rider), ability limits used this round. Card bug fixed: Farewell read the play event before it existed, crashing every bot check of the spell (the bot still pays X with one die, so discards nothing; see Player advice, removal) | 1578 turn starts in 27 replays, 33 s, no errors, 15 rebuilt approximately. The bot's first step is the same kind as the player's at 38%, the same card or target at 27%; the player's step is among the bot's 3 best actions at 45%. By the player's step (kind agreement): play an ally 90%, play a ready spell 58%, pass 48%, use a spell 40% (the bot plays an ally instead at 48%), attack the phoenixborn 16%, attack a unit 13%, phoenixborn ability 12%, meditate 5%, die power 5%. Falls by round: 47%, 38%, 35%, 21% (round 4 on). By plan: burn 49%, battlefield 35%; P13 53% (the highest), P11 and P02/P03 lowest (23 to 27%). meditateMore chooses differently from default at 7% of the positions and agrees no better (38%, exact 28%). 2191 specs pass |
| 2026-12-17 | Win plans in the replays (3d08f2ade): `WinPlan.js` puts each hit on a phoenixborn down to battlefield, burn, fatigue or the player's own card, from the chat log (in a mirror match, a hit goes to the defender or the burn player's opponent); `server/scripts/winPlans.js` lists each game's plan and each player's wins, losses and share of damage by plan, with their burn cards. ReplayFile now also gives spectators pseudonyms (the chat names them), replaces names inside chat text and the game name, and drops the players' account details (avatar, settings, rating) | 27 games: 18 battlefield, 3 burn, 6 mixed, none by fatigue. P13 won 5 of 6 (2 burn, 3 mixed), 64% of the damage dealt as burn. Details under Win plans. No player or spectator name is left in the read replays (checked against all 24 names) |
| 2026-12-17 | Dice economy, first pass (9b1e9e8be). Diagnosed from bot games on the replays' decks: at each pass the bot held 3.4 ready dice. Fixed: `CardAction.meetsRequirements` dropped its ignored requirements, so `getAllActions({ ignoreDiceCost: true })` left out spellboard and unit actions the dice could not pay for and the bot never meditated for them; BotBrain's check that an action spell can resolve was always false for a spell with no target to choose (Kneel, Generosity, Gates Thrown Open), so the bot never played those. Experiment meditateMore (`meditateForBetter`): meditate for an action scoring more than the best affordable one by 1 (MeditateMargin), not only when nothing is affordable. Tried and dropped: scoring actions with dice worth nothing when passing (no change: what is affordable at a pass scores below zero anyway). Players meditate from the deck 85% of the time (305 of 358 cards), about 1.6 cards a meditation | Dice spent per round (rounds 1 / 2 / 3), against the players' 9.4 / 9.0 / 7.5: 7.0 / 7.6 / 6.7 before, 7.7 / 8.1 / 8.0 with the fixes, 8.0 / 8.5 / 8.0 with meditateMore; meditations 0.2, 0.5, 0.7 a round (players 1.2); conjurations 2.2 to 2.4 in round 1 (players 3.0); ready spell uses 1.8 to 2.1 (players 3.2). Win rates: the fixed default against the old behaviour 51% over 1200 Adventuring Party games (52% in close matchups, 108/208) and 51% over 600 Ascendancy games; meditateMore against default 51% (54% in close matchups, 78/144) and 50%. No gain: meditateMore not turned on in default. No new errors or stalls. 2176 specs pass |
| 2026-12-17 | Replays against the bot (9b1e9e8be): `ReplayFile` reads the 27 competition replays in `data/replays/` (players as pseudonyms P01 to P15), `GamePace` gives each player's figures round by round, BotGameRunner's `onSnapshot` gives bot games the same snapshots (copied when taken: the state shares card tokens with the game), and `server/scripts/gamePace.js --bots` has the bots play the replays' decks from both seats. Card bugs found: Farewell (reads the play event before it exists) and Rally the Troops (no ally chosen) crash in bot games | Bots (default) against the players, per player per round, rounds 1 / 2 / 3. Meditations 0.2 / 0.2 / 0.3 against 1.3 / 1.2 / 1.1; dice spent 7.0 / 7.6 / 6.7 against 9.4 / 9.0 / 7.5 (of 10); ready spell abilities used 1.8 / 2.1 / 2.2 against 3.2 / 3.0 / 2.5; conjurations 2.2 / 2.3 / 1.9 against 3.0 / 3.2 / 2.8; die powers 0.5 / 0.4 / 0.3 against 0.9 / 0.9 / 1.1; attacks 0.9 / 1.5 / 1.4 against 2.1 / 2.1 / 1.7; reaction spells 0.2 / 0.3 / 0.3 against 0.2 / 0.7 / 0.5. Ready spells set out in round 1 are alike (2.6 against 2.9), as are game length (3.9 rounds against 3.7) and damage taken. 9 of 54 bot games errored (the two cards). The bot leaves 2 or 3 dice a round unspent and hardly meditates: dice economy is the largest gap |
| 2026-12-17 | Unit abilities, simple version (9b1e9e8be): `abilityCount` in BotCombat counts a unit's abilities it can still use in play (actions, reactions and interrupts, persistent effects, and each keyword it has, however it got it; not abilities that trigger as it enters play, now marked by `entersPlay()`, nor those that only work from hand), and `unitAbilityValue` adds that much per ability to a unit's value in attacks, blocks, guards and the board evaluation. Only in the experiment profile unitAbilities (1 per ability). Benchmarks moved off the early precons to the Adventuring Party decks (`--decks 6 --repeat 5` short test, full round robin) and Ascendancy; botGames.js gained `--max-minutes` (default 10), a progress line each minute, and `--decks` | Against default: 50% over 300 games of the first Adventuring Party set (41% in close matchups, 33/80), 51% over 1200 Adventuring Party games (51% in close matchups, 92/180), 49% over 300 Ascendancy games (45% in close matchups, 18/40), 49% over 560 games of the old precon file; no errors or stalls. No measurable gain: not turned on in default. Next: value what abilities do (Next, item 9). 2165 specs pass |
| 2026-12-16 | Reactions plan step 3 committed (5990ab9b8): BotDiceLowering picks the opposing dice to lower that switch off the most expected reaction harm (chance in hand × a flat 4 points a reaction, from BotReactionThreat), trying every set of up to 2 dice; BotDicePromptStrategy uses it for any lower-die prompt on opposing dice, filling spare picks with power dice. With illusionPower the bot uses the illusion power after its card plays, when the switched-off harm is at least 1 and no affordable card or held reaction spell needs the die. Only in the experiment profile illusion | Against default: 50% over 560 precon games (49% in close matchups), 50% over 1200 Adventuring Party games, 50% over 600 Ascendancy games; no errors or stalls. Rarely used: 97 times in the 560 precon games, mostly because a card play needed the die. Reaction spells played against it were no fewer than against default (450 against 443 on precons). Not turned on in default. 2151 specs pass |
| 2026-12-16 | Reactions plan step 2 committed (9821bd994): BotReactionThreat lists the opponent’s optional reactions on cards in play and the reaction spells it may hold, with trigger events, dice cost and chance in hand (a hypergeometric chance over its unseen cards when the list is known; otherwise only spells seen in its discard, up to 3 copies), kept only if its ready dice, or a given set of dice, can pay. Nothing uses it yet. Limitation: it lists a reaction whoever triggers it (Scrap Hound and Galewind Hawk react to their own side’s attacks), so callers must check the when condition against the event they have in mind | No behaviour change. Run on every bot turn step of 610 games (80371 calls): no errors. Most listed: Flash Strike, Crescendo, Fate Reflection, Particle Shield; Jessa Na Ni’s Screams of the Departed the most common reaction in play. 2143 specs pass |
| 2026-12-16 | Reactions plan step 1 committed on branch bot-reactions (87c6fca90): BotReactionPolicy scores each reaction or interrupt offered in the context of its triggering event (damage an interrupt answers counts as dealt) and passes when none is worth its costs (scoredReactions); the scorer reads preventDamage and autoTarget targets; costs are paid without the dice a reaction spell in hand needs, when possible (reserveReactionDice). Both on in default | Against the bot without them: 51% over 560 precon games (54% in close matchups), 50% over 1200 Adventuring Party games (51%), 50% over 300 Ascendancy games (identical games: their reactions, such as Dodge and Nullify, use effects the scorer cannot read, so are still played as before); no errors or stalls. 2135 specs pass |
| 2026-12-16 | First Ascendancy run, no code change (--round-robin --group ascendancy --repeat 5 --seed 1). Card abilities that host or resolve exhausted dice get used (Photovoltaics 494 times, Skybreak Captain 482, Reconfigure 476). Die powers: natural 113 uses; artifice, astral and illusion none, because powerDice() offers only natural | 150 of 150 games finished, no stalls or errors, 4.2 rounds on average. Deck win rates: The Sentinels of Skies 92%, Eye of Oblivion 88%, The Shaper of Storms 52%, Blacksand Syndicate 42%, The Spark of Invention 24%, The Garden of Brilliance 2% |
| 2026-12-16 | Phase 2 step 5 committed (1ec3a239c): BotEvaluation judges the board (phoenixborn life weighted near zero, units, hand, dice, spellboard); BotActionScorer predicts each action's change to it from its game actions and the targets the policy would pick; the bot takes the best first and skips actions not worth their costs (scoredActions, now default). Unreadable effects score as worth their costs. Experiment unitDice: a unit also worth the dice it cost (play or summon cost). Card bug found: Seeds of Aggression crashed when copied by Copycat with no unit to choose (66cfd1519) | Against the previous default: 56% over 1200 Adventuring Party games (58% in close matchups), 59% over 560 precon games (73% in close matchups); against baseline 79% on precons; no errors or stalls. unitDice against default: 50% on both. 2071 specs pass |
| 2026-12-16 | Phase 2 step 4 committed (615fa9da9): BotAttackPlanner scores every attack (phoenixborn attacks against simulated chump blocks, unit attacks, the value of clearing a blocker for next turn's swing) and replaces the rule-based attack and the aggressive profile; chump blocks when the blocker is worth less than the damage (chumpBlocks); the natural die power clears 1-life units (dicePowers); damage targets prefer a unit the damage destroys | New default against the previous one: 54% over 1200 Adventuring Party games (57% in close matchups), 51% over 560 precon games; no errors or stalls. Parts measured alone: chump blocks 52%, natural power 51%, planner against the simple attack 52% on both benchmarks. 2057 specs pass |
| 2026-12-16 | Phase 2 step 3 committed (611d4befa): the bot meditates from the top of its deck for the dice sides an action needs (meditateForDice, on in default); fight estimates count armor; pbGuardTrades setting (the phoenixborn guards units worth keeping that would trade) in an experiment profile. Bugs found: bots could not pay either/or dice costs (Empower) when holding both kinds; an optional bot target left empty crashed Empower; the meditate prompt crashed on a die left selected by an earlier prompt | Meditation: 61% against the previous default over 1200 Adventuring Party games (74% in close matchups), 53% over 560 precon games. Armor: no measurable change. pbGuardTrades against aggressive: 52% and 50%, not yet proven. 2050 specs pass |
| 2026-12-16 | Phase 2 step 2 committed (494e6f699): the policy ranks the bot's ability targets, judging lasting effects and alterations by what they do to the target (smartTargets); bots use phoenixborn abilities (phoenixbornAbilities); bots skip actions with nothing to target; Strengthen's bot-only condition removed. Card bugs found: Odette Diamondcrest crashed with no units in play, and Copycat crashed on James Endersight's shuffle when no ally was found | default beats the previous default 62% to 38% over 1200 Adventuring Party games (71% in close matchups); aggressive still loses to default, 48% to 53%; no errors or stalls; 2041 specs pass |
| 2026-12-16 | Phase 2 step 1 committed (05c7a1306): bot profiles (baseline, default, aggressive), BotCombat fight estimates, smart defence (block by trade value, chump only against lethal damage, phoenixborn guards a unit that would lose), trade-based attack behind the aggressive profile, --bot1/--bot2 with wins by profile and in close matchups. Meteor fixed when copied by Copycat | default beats baseline 54% to 46% over 1200 Adventuring Party games and 52% to 48% over 560 precon games; aggressive 49% on both; 2036 specs pass |
| 2026-12-16 | Fixed matchups committed (7ca812ba6): `--matchups`, `--round-robin`, `--repeat`, `--seed`, `--summary`; benchmark file `server/scripts/botMatchups.json` (first 8 precons, every pair, 5 games from each seat) | 280 games in 53 s, all finished; same seed gives identical results; 2019 specs pass |
| 2026-12-16 | Increment 3 committed (e5fd849ad): `BotGameRunner` and `node server/scripts/botGames.js`. Fixes from its runs: bot defence crash, bot fatigue, bot-vs-bot defenders, impossible dependent targets, `BotBrain` reading actions before targets; card bugs in Foresight (empty deck), Imperial Ninja (empty hand), Small Sacrifice, String Mage, Vanish | 200 of 200 reborn precon games finish, no stalls or errors; 2013 specs pass |
| 2026-12-16 | Increment 2 committed (b2bfed9ba): bot turns run in `ActionWindow`, chosen by `BotTurnPolicy`; `BotTurn` removed | Same choices as before, now through End Turn and the pass prompt; 2003 specs pass |
| 2026-12-16 | Increment 1 committed on branch `bot-controller` (21a28f002): `BotController`, `BotChoicePolicy`, hook in `game.continue()`, `originAction` on select prompts | Bot makes its own Generosity choices and heals its damaged unit; 2000 specs pass |
| 2026-12-16 | Assessment and roadmap written | Increment 1 started |

### Baseline from the first runs

Games between reborn precons last 3.9 rounds on average, because both bots attack the phoenixborn every turn and rarely block. Real games run longer, so combat and defence are the first Phase 2 targets. Other gaps the runs showed:

- The bot plays action spells whose second target cannot be chosen, and loses the card and its dice. `BotBrain` now checks dependent targets (fixed with Increment 3).
- The bot's die strategy only picks basic dice, so it skips raises it could make with class dice.
- On the benchmark (seed 1), deck win rates run from 81% (The Mist Guardian) to 4% (The Children of Blackcloud). Both seats are played, so the spread is deck strength plus decks the generic bot plays badly; Phase 3 profiles should narrow the second part.
- The bot often aims its own abilities at its own cards (Summon Gilder damaging its own Gilder, Strengthen on an opponent's unit). Phase 2 step 2 fixed this: the policy now ranks the bot's ability targets.
- Every reaction costs a power die (player advice). The opponent's power sides that are showing say which reaction spells they could play, e.g. Ice Trap with a nature power die, Sympathy Pain with charm or sympathy. Dice are public, so a bot may use them. A threat model would combine the reactions on the opponent's cards in play, read from the engine with their real costs (Jessa Na Ni's Screams of the Departed costs a basic die), with every reaction spell of a magic showing on a power side, narrowed by revealed cards. Deck lists are hidden, except in precon formats. The model would guide play order and attacks. The bot should likewise keep a power die for a reaction it holds.

A change sits behind a profile setting and is measured head to head against the current default (`--bot1 <experiment> --bot2 default`) first with a short test, `--round-robin --group aparty --decks 6 --repeat 5 --seed 1` (the first Adventuring Party set: 300 games, about a minute), then on the full `--round-robin --group aparty --seed 1` (the Adventuring Party decks, built to be balanced: 1200 games) and `--round-robin --group ascendancy --repeat 10 --seed 1` (600 games). Until 2026-12-17 the first benchmark was a file of the first 8 precons (`botMatchups.json`); it was dropped because many early precons are not effective decks as they are, so results before then quote it as "precon games". Runs stop after `--max-minutes` (default 10).

### Player advice to test

Each rule becomes a profile setting, measured head to head against the current default.

- **Attack units more than the phoenixborn.** A unit attack either hits the unit or makes the phoenixborn guard, which puts damage on it and uses its once-per-round guard. A phoenixborn attack invites chump blocks and usually trades badly.
- **Chump blocks are usually right.** The bot's chumpBlocks setting follows the rule below; it beat blocking only against lethal damage 52% to 48%.
- **The phoenixborn guards only a valuable unit**, or one that can trade well next turn (Hammer Knight's extra damage when it destroys a unit can take out two units). It rarely guards when the attack would not destroy the unit.
- **Meditating costs little.** Intermediate players often meditate at the start of a round to get the dice sides their cards need. Spin-down decks (cards that lower or change dice) are the exception.
- **There are no mulligans.** Precons come with a recommended first five: usually 2 or 3 ready spells, a big ally, and a flex slot chosen after seeing the opponent's phoenixborn and dice.
- **Spend all your dice each round.** Dice left unspent at the end of a round are wasted. Passing first is strong only when you have spent more dice than your opponent and they have no main actions left, so they must pass too.
- **Chump block when the blocker is worth less than the damage it stops.** Players often hold back an attack while chump blockers stand, and clear them first.
- **Clear chump blockers before the big swing.** With a side action where possible: the natural die power (1 damage to a unit) or a card that deals damage. Otherwise attack the blocker with a small unit this turn and make the big attack next turn.
- **Frog up.** A natural die on its power side (the frog symbol) is always useful, for its 1 damage to a unit.
- **Attack sooner with valuable units** (user, 2026-12-17). Players attack sooner with a valuable unit so its value is realised before the opponent can take it with a cheaper removal play. Cheap units that rely on a swarm attack less, but are exposed to area damage such as Mist Typhoon, 100 Blades and Nature's Wrath. The first is the experiment attackValuable (no gain against bots, which may not use removal as players do). The second is not built: it needs a model of the opponent's area damage (from its deck list or the cards seen), as `BotReactionThreat` models reactions, to discount a wide board of cheap units, and above all the bot's own summons now that summonUses builds wider boards.
- **Removal.** Cards that take a unit off the battlefield are called removal. Removing an opposing unit often needs its condition set up first: Fester after a natural die power (the frog's 1 damage), Farewell with X chosen to match the unit's life. Removing your own units matters too: a phoenixborn with a small battlefield (4 is small) clears exhausted units that clog it, with Self Sacrifice, Fear or a number of ceremonial cards. The bot does neither yet: it scores one action at a time, so a ping that sets up Fester is not valued for it, and it pays Farewell's X with one die whatever the target.
- **The prepare-phase discard is rarely worth it.** It happens at the start of the round, after the dice are rolled and before drawing up to 5. A card that can’t be played is usually better meditated. The exception is the very start of the game, for decks that discard a type of card and then bring it back from the discard pile.

### Win plans

Games are usually decided on one of three axes, and a deck is built around one of them. The bot plays every deck as a battlefield deck today, so knowing its own plan and its opponent's is the core of Phase 3.

| Plan | How it wins | Its units | What the bot should do |
| --- | --- | --- | --- |
| Battlefield | Wins fights, then unit attacks reach the phoenixborn | Many, and the main threat | Trade well, attack units first (above), keep attackers alive |
| Burn | Direct damage to the phoenixborn from cards such as Molten Gold and Fire Archer | Only enough to block attacks | Spend dice on damage to the phoenixborn rather than units; block and guard to survive, not to win fights |
| Fatigue (mill) | The opponent's deck runs out; each card they cannot draw deals fatigue damage to their phoenixborn. Cards such as Abundance and Orchid Dove speed this up | Few, defensive | Make the opponent draw; hold off the battlefield until fatigue lands |

- **In the replays (2026-12-17, `node server/scripts/winPlans.js`).** Each hit on a phoenixborn is put down to the nearest action logged before it (`WinPlan.js`: an attack, block, guard or a unit's ability in an attack is battlefield; a card played, or a card or die used outside an attack, is burn; fatigue as logged; damage a player deals their own phoenixborn, such as Odette's, kept apart). A win is one plan when it dealt 75% of the loser's damage, otherwise mixed. Of the 27 games: 18 battlefield, 3 burn, 6 mixed battlefield and burn, none fatigue (fatigue only added 1 or 2 damage in the longest games; no mill deck among them). 5 games ended in a concession and 1 unfinished. Burn comes from a small set of cards: Chant of Revenge, Final Cry, Sympathy Pain, Fire Archer, Jessa Na Ni's ability, and for Astrea Frost Bite, Mark of the Goddess and Eternity Flame. Most of it is triggered by units being destroyed (Jessa, Final Cry, Chant of Revenge), so a burn deck's battlefield is its fuel: it trades units to deal damage, rather than to win fights.
- **P13 (Jessa Na Ni), the burn specialist:** won 5 of 6: 2 burn, 3 mixed (about half and half), lost once to battlefield. 64% of the damage P13 dealt was burn (Jessa Na Ni 22, Final Cry 16, Chant of Revenge 14, Sympathy Pain 8). P09 played Jessa Na Ni too, dealt 93% burn, and lost both games to battlefield: comparing the two players' choices on the same phoenixborn is a natural first study for the agreement measure. The Astrea players lean on burn as well (P06 88%, P08 45%); the rest are battlefield players (77% to 100%).
- **Telling the plans apart.** A deck's plan can be read from its own list: how many cards damage the phoenixborn, how many units it plays, how many make a player draw. The opponent's deck is hidden except in precon formats (above), so the bot infers its plan from what it has seen played.
- **Against each plan.** Facing burn, the phoenixborn's life is the clock: pressure early rather than trade slowly. Facing mill, avoid drawing extra cards and count the cards left in the bot's own deck.

### Ashes Game Story (community tool, reviewed 2026-12-17)

[Ashes Game Story](https://schmendrix.github.io/Ashes-game-story/) ([source](https://github.com/schmendrix/Ashes-game-story), AGPL like Ashteki) is a single page by a community member that charts a game from its pasted chat log or its replay snapshots. It has no deep formulas: its measures are a simple material count, cruder than `BotEvaluation`. What it measures, at the end of each turn pair (both players' turn N):

- **Health:** phoenixborn life minus damage minus drowning level.
- **Dice advantage:** ready dice, player 1 minus player 2 (10 each per round).
- **Battlefield value:** the dice cost of each player's units in play. Conjurations get values set by hand: Raptor and Pterra Hatchlings, Raptor and Pterra Herders, Pack Wolf, Salamander Monk Spirit 0.5; Fallen, Hand of Spear and Shield, Rubble Spirit, Ancestor Spirit 1; Luminous Seedling and Brilliant Thorns 2; Reborn Chimera and Divinity Mount 3; **Blood Puppet and Weeping Spirit -1**. Alterations add to the unit they are on: Spark 1, Ice Buff 0.5, **Fade Away and Playtime -1**.
- **Total resource advantage:** dice advantage plus battlefield advantage, like a chess engine's material count. A **pivot turn** is one where it moves by 2 or more.
- **State labels**, from who leads on dice and on battlefield value (any lead counts):

| Label | Dice | Battlefield |
| --- | --- | --- |
| Dominant Position | leads | leads (same player) |
| Committed Advantage | even | leads |
| Unrealized Advantage | leads | even |
| Split (Proactive / Reactive) | one player leads | the other leads (the battlefield leader is proactive) |
| Parity, or Comfortable Parity when one has more health | even | even |

"With Compensation" is added when the leader is 6 or more life behind.

What we take from it (Next, item 11):

- **A real gap in the evaluation.** `BoardModel.side` counts every unit in play as worth its attack and life to its controller. Blood Puppet (Cursed 1: wounds its controller's phoenixborn each round end) and Weeping Spirit (cannot block, removing it costs a discard) are put on the opponent's battlefield as burdens, so the bot reads a Blood Puppet on its own side as a small gain and a Summon Blood Puppet as giving the opponent a unit. Alterations are not valued at all.
- **Material as a replay measure.** `GamePace` reports what each player did; this adds who was ahead. Ready dice plus battlefield dice value per player, by turn pair and round, in the replays and in the bots' games on the same decks: whether it predicts the winner (a check on `readyDie` and the `unitDice` weight), and whether the bot falls behind early or holds a lead and fails to convert it. `BotEvaluation.diceCost` already gives the battlefield half.
- **The labels as diagnostics, not rules.** "Unrealized Advantage" at the end of a turn pair means dice left unspent while the board is even: how often the bot ends in it against the players is another view of the dice economy gap.

Not taken: exact dice parity (one die either way changes the label, and snapshots taken mid-turn make it noisy); chat-log parsing (we have the structured snapshots); hand size and spellboard, which it leaves out.
