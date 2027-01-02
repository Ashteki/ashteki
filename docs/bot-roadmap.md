# Ashteki bot: assessment and roadmap

Started 2026-12-16; condensed 2026-12-20 (bug fixes, finished plans and the full progress log are in git history; `docs/bot.md` describes how the bot works now). Keep it up to date as bot work lands: a row in the experiments table, and the Next list.

## Measuring a change

A change sits behind a `BotProfile` setting and is measured head to head against the current default (`botGames.js --bot1 <experiment> --bot2 default`):

1. Short test: `--round-robin --group aparty --decks 6 --repeat 5 --seed 1` (300 games, about a minute).
2. Close matchups (`--matchups data/matchups/<set>-close.json`): aparty (1200 games), ascendancy (200), redrains (540), time (320). Only about a fifth of the full round-robin games are in matchups whose winner depends on play, so the close sets show more. The full round-robins (`--group aparty`, `--group ascendancy --repeat 10`) still work.

Over 1200 games the margin of error is about 3 points either way, so changes that alter few decisions cannot show. Measures that need no win-rate run:

-   **Pace** (`gamePace.js --bots`): dice spent, meditations, spellboard uses, attacks and the board, round by round, and the turn exchanges, from the players' replays against bots on the same decks.
-   **Agreement** (`botAgreement.js`): the bot's first step at each replay turn start against the player's; `--versus <profile>` counts the positions where two profiles choose differently.
-   **Play-outs** (`replayPlayouts.js --bot <experiment> --versus default`): each replay turn start played to the end with each profile on the same seed, compared as pairs (sign test z). The positions are the players'; the opponent is still a bot.
-   **Coverage** (`botGames.js --coverage`): what the scorer could and could not read, card by card.
-   **Games against people** (`GET /api/bot/games`): set `BOT_PROFILES` (e.g. `{"default":1,"pbFlat":1}`) on the lobby. The only measure against people, but it gathers slowly: one experiment at a time. Not started yet (every lobby bot plays default).

Replays: 27 games by top players from a recent constructed competition are in `data/replays/` (ignored by git; players are pseudonyms P01 to P15). Only turn starts can be compared: there is no snapshot between a step and the next.

## Where the bot stands

Bot games last about 4 rounds; the replays average 3.7, so the short games are real. Deck win rates are wide (Adventuring Party: The Witch 91% to The Illusionist 4%): decks whose plan pays off over several rounds (ready spells, Focus, status tokens, allies dying) lose.

Against the players on the same decks (2026-12-17 to 19) the bot spends about 8 of 10 dice a round (players 9), but spends them earlier: about two a turn against the players' one. It meditates 0.7 times a round (players 1.2) and uses its spellboard about as often. It builds a wider board (3.2 units against 1.8 at the end of round 2) and buys the same board with about 12% more dice. Agreement with the players' first step is 42 to 43%. Against another bot it turns a board lead into damage as players do, but at the players' positions it attacks the phoenixborn less (Converting battlefield advantage, below).

Why most experiments score 49 to 52%: the bot looks one action ahead, much of what it values is a constant, and a default opponent does not punish what players punish (units played early, dice spent early). A change to one rule moves a handful of decisions.

## Next

**Current: converting battlefield advantage to phoenixborn damage.** See the section below. To test soon: priorities by life totals and strike wide, and the damage-threat model for sequencing units (Player advice).

1. **Value what the dice buy.** summonUses was the first step. Still to score: dice-changing cards (Accelerate, Magic Syphon, Rose Gardener), readying exhausted spells (Gates Thrown Open).
2. **Attack and action on one scale.** The attack score and the action score are compared through `attackWeight`; pbDamageByLife and blockCost moved the planner onto the evaluation's scale in part.
3. **Scorer coverage.** Left after thenSteps, attachedEffects and resolveDice (usually unread: 17 of 71 abilities in the short test, 9 of 60 in Ascendancy; 14% of scorings): changeDie targets, choices on a player (ChooseGameAction, ConditionalAction, discard), artifice dice, cancels (`changeEvent`), status tokens, a then target that depends on the step before having happened. Perhaps read the events an action builds (`getEventArray`) instead of action names, or per-card hints.
4. **A time horizon in the evaluation:** value ready spells, status-token spells, card draw and an ally's death that feeds a token spell over the rounds left (as summonUses does for summons); race when the opponent is low or the bot loses the long game, build when ahead (Win plans).
5. **Ascendancy dice:** value hosted dice in the evaluation; keep a die on its power side when a hosted-die ability wants it; the time, artifice and ceremonial powers.
6. **Unit abilities by what they do** (unitAbilities only counts them): abilities valued with the scorer's readers, drawbacks (Fearful, Bound) counted against the unit, spent abilities discounted.
7. **Units that harm their controller:** controllerHarm (with playerTargets and fixedTargets) gains on the decks with the cards (54%, 61% in close matchups) and is level elsewhere: decide whether to put it in default. Left: other player targets and choices; Playtime's damage and its puppet when the unit dies.
8. **Economy:** pin dice the hand can use; class dice for raises (the die strategy picks only basic dice).
9. **Agreement, further:** targets of steps, attackers and blocks (from the attack snapshots), first fives.
10. **Draw engines:** `drawValue` (0.25) suits most decks; a deck whose engine is card draw would want more, in a deck specialist profile.
11. **Leftovers:** the remaining `isBot` branches in the engine (warnings, "may" choices, dice matching) behind BotChoicePolicy; a random-option baseline; prove or drop pbGuardTrades.
12. **Simulation:** simTurn leans positive (53% over 914 games, 1.5 standard errors). With the engine resolving the action, the evaluation is the limit: delayed effects, exhaustion tokens, lasting effects, a unit's abilities. Next: judge after the opponent's reply or at the end of the round; fit the evaluation to results; simulate attacks against the main action; a cheaper copy than a rebuild for search. Unexplained: Rowan Umberend's ability is not offered in the copy.
13. **Dice tempo against a swing:** most deaths to a top-of-round swing come after the bot has spent its dice early, while the opponent, with dice left, builds the swing in its later turns (Findings). The diceTempo experiments made the pace match the players' with no gain against bots. Ideas: keep dice back for blockers or removal when the opponent has more dice left and goes first next round; value ready dice at the end of the round by what the opponent can still do; count the units the opponent can still summon this round in BotThreat's swing.
14. **Free kills:** players take a clean kill of a cheap unit more than bots, but freeAttacks (always first) lost (48%). When players take it is still to find: the kill's value against the action's, the dice left, whether the unit would act; and setting up the kill with free abilities first.

## Converting battlefield advantage

The question (opened 2026-12-17): why bots don't turn a battlefield advantage into phoenixborn damage as players do.

**Bot against bot, they do.** Players deal 0.08 damage a round per point of board lead, bots 0.07. Bots attack the phoenixborn with more units at once (2.8 against 1.7) and get more through; defending, players block more (61% of the blocks they could make, bots 46%) and guard with the phoenixborn less (28% of unit attacks, bots 39%). Bots build wide boards on both sides, and the damage per round comes out like the players'.

**At the players' positions, they don't.** At the 95 turn starts where a player attacked the phoenixborn, the bot did at 20%. Why it did not (first look):

| Why the bot did not attack                                        | Positions |
| ----------------------------------------------------------------- | --------- |
| It attacks                                                        | 23        |
| A main action (mostly a summon) scored more than the attack       | 31        |
| It meditates for the round first                                  | 14        |
| No attack scored above 0 (it expects blocks players did not make) | 13        |
| A side action first (it may attack after)                         | 9         |
| No unit could attack                                              | 5         |

pbDamageByLife and blockCost went into default and raised that agreement to 35%. Counting the attackers' exhaustion (attackerExhaustion, exhaustionBlocks) moved the bot away from the players: players attack as if exhaustion costs the attacker nothing. Players also attack with 0-attack units, which the planner leaves out. The bot-against-bot benchmark cannot show the gap, as both sides convert alike.

Next steps to try:

1. **A benchmark the gap can show in.** Play-outs, default against attackFlat: level over 1065 positions (z -0.6); attackFlat better only where the player played an action spell (z -3.1 over 68, perhaps chance). Still to try: damage per board lead as the measure; an opponent that plays like the players.
2. **Priorities by life totals** (from [Combat Mastery 1](https://wiki.ashes.live/books/articles/page/combat-mastery-1-tips-to-improve-your-decision-making-in-ashes-reborn)). An attacking and a defending priority, which can differ: fight for the battlefield by default, attack the phoenixborn once the opponent is low, protect its own once the bot is low. pbDamageByLife covers attacking in part. For defending: block and guard big attacks freely while the bot's life is high, less once it is low. Measure by agreement on attacks, blocks and guards.
3. **Strike wide** (same article): with more ready attackers than the opponent has unexhausted units, at least one gets through, so attack the phoenixborn with all of them. Check it against the 95 positions.

## Reactions

Each player may play one reaction spell a turn, and its cost is what stops one: a power die of one magic (27 spells, illusion the most), a class die (11, which lowering that magic's dice stops), or basic dice (5, nothing dice-based stops them). Built: the bot's own reactions (`BotReactionPolicy`, with dice kept back), the threat model (`BotReactionThreat`), and the illusion power by the reactions it switches off (`illusion`, no gain: the die is rarely spare).

Open: **play around reactions.** Discount an attack or play by the expected harm of the reactions it triggers (test each threat's `when` against the event the bot's action causes); prefer the risky play once the reaction is used or the power dice are spent, or bait it. The bot's own reactions to its own plays (Scrap Hound, Flock Shepherd) should add to the play's score. Needs matchups where reactions matter: illusion decks (Eye of Oblivion, Blacksand Syndicate), time decks, Ice Trap decks.

## Player advice

Each rule becomes a profile setting, measured against the default.

-   **Attack units more than the phoenixborn.** A unit attack hits the unit or uses up the phoenixborn's guard; a phoenixborn attack invites chump blocks. Not tested as its own setting.
-   **Chump block when the blocker is worth less than the damage it stops** (built). Players often hold back an attack while chump blockers stand, and clear them first.
-   **Clear chump blockers before the big swing**, with a side action where possible (built in part: the planner values clearing a blocker; the natural power clears a 1-life blocker).
-   **The phoenixborn guards only a valuable unit**, or one that trades well next turn (pbGuardTrades, unproven).
-   **Spend all your dice each round; meditating costs little** (built: meditateForRound). Passing first is strong only when you have spent more dice than your opponent and they have no main actions left.
-   **Frog up.** A natural die on its power side is always useful, for its 1 damage to a unit.
-   **Attack sooner with valuable units**, before cheap removal takes them (attackValuable, no gain against bots). Cheap swarms are exposed to area damage: needs a model of the opponent's area damage, like `BotReactionThreat`.
-   **Sequence units around the opponent's damage** (from [Combat Mastery 2](https://wiki.ashes.live/books/articles/page/combat-mastery-2-tips-to-improve-your-decision-making-in-ashes-reborn), to test soon). Count the damage the opponent can deal now (Water Blast, ready spells, next turn's attacks); don't put out a unit whose life matches it, play cheap units first to absorb removal, attack with a unit before removal reaches it, pass rather than give a good trade. A damage-threat model would let the scorer discount a summon by its chance of dying before it acts, and would cover area damage too.
-   **Removal** often needs its condition set up first (Fester after a frog ping, Farewell with X matching the unit's life); a phoenixborn with a small battlefield clears its own exhausted units (Self Sacrifice, Fear). The bot scores one action at a time, so does neither.
-   **No mulligans; the prepare-phase discard is rarely worth it** (meditate the card instead), except for decks that bring a card type back from the discard pile.

## Win plans

| Plan        | How it wins                                                 | Its units             | What the bot should do                                       |
| ----------- | ----------------------------------------------------------- | --------------------- | ------------------------------------------------------------ |
| Battlefield | Wins fights, then unit attacks reach the phoenixborn        | Many, the main threat | Trade well, attack units first, keep attackers alive         |
| Burn        | Direct damage to the phoenixborn (Molten Gold, Fire Archer) | Enough to block       | Spend dice on phoenixborn damage; block and guard to survive |
| Fatigue     | The opponent's deck runs out (Abundance, Orchid Dove)       | Few, defensive        | Make the opponent draw; hold off the battlefield             |

The bot plays every deck as a battlefield deck. In the replays (`winPlans.js`): 18 battlefield wins, 3 burn, 6 mixed, none by fatigue. Burn comes mostly from units dying (Jessa Na Ni's ability, Final Cry, Chant of Revenge, Sympathy Pain, Fire Archer), so a burn deck trades units for damage. A deck's plan can be read from its own list; the opponent's only from what it has played (except in precon formats).

## Deck specialists

`jessaBurn` (setting `deathTriggers`) is for P13's Jessa Na Ni burn deck. As built it is neutral: play-outs z +0.3 on two seeds, 504 against 503 wins of 560 against the replay decks. The deck wins about 90% for either profile against default bots, so there is little room to show a difference. Counting its own attackers' deaths in the attack planner hurt (z -3.7: it threw units away and lost the board), so that is left out.

Next for it: Fear's `then` chain (3 copies, unread); Sympathy Pain (value taking phoenixborn damage while it is in hand, against chump blocking); Meteor's extra damage (a `then` built by a function); a stronger opponent (Tristan P15, Jessa P09, Rin P05, a mirror); in the lobby, choose the profile by the bot's deck once a profile shows a gain.

## Findings

-   **Turn exchanges** (2026-12-19, `gamePace.js`): from turn start to turn start, the change in the turn player's lead in ready dice and in battlefield value. Players and bots alike make a bad exchange (dice lead down, board not up) in 11 to 12% of turns. Free gains (a lead up, neither down) are 9% of players' turns and 6% of bots': mostly a cheap unit killed by a unit attack with nothing lost, in rounds 1 to 3. A dice lead at one moment predicts nothing; the battlefield is the lasting indicator.
-   **Top-of-round swings** (2026-12-18, `swingCount.js`): 24% of the replays' wins and 20% of bot games end in one. The threat model foresaw 70% of the bots' swing deaths, so the bot sees the swing but does not act enough on its last turn. Bots that died to it had 2.3 ready dice on that turn against 6.5 for those that lived, and the threat was rarely there when the round began. meditateFromHand fixed the cases where the bot had dice but no deck left to meditate.
-   **Chained List** (2026-12-21): every profile now obeys it (no chained card in the first five, none played and no chained conjuration brought into play in round 1; `docs/bot.md`). 16 of the 25 Adventuring Party decks hold a chained card, so deck win rates and matchups from before this date are not comparable with later ones; profile comparisons are, as both seats obey it. The short test ran clean (300 games, no stalls or errors).
-   **Play conditions** (2026-12-21, from a live game): the scorer read an action spell's play ability without its `condition`, so Bound Soul played Take to the Skies with Dimona ready and got no Divinity Mount. It now counts a spell whose condition fails as doing nothing, for every profile (also Clashing Tempers, Rile the Meek, Blood Brawl).
-   **Dice to resolve** (2026-12-21, from nosuchmethod's games): Bound Soul played Rayward Recruit and Shining Stag Mount and put no divine die on a unit. For its own dice the die prompt took its basic dice without checking they were legal, and a single-die prompt has no `numDice`, so it selected nothing. A prompt that resolves dice's powers (`resolveDie`: also Blessing of Lightning, Radiant Light, Silver Paladin, Pride, Snake Bite) now takes the legal dice, as many as the prompt allows, for every profile.
-   **Cards to hand** (2026-12-21, from nosuchmethod's games): Bound Soul played Glory Aspirant and took nothing from its deck. Its target is a `move` to hand, which the choice policy scored as neither help nor harm (the destination is reset to its default when the engine checks the ability), so the optional target was left empty. A move to hand from the deck or discard pile now helps the card's owner, as a `returnToHand` from a pile did, for every profile with `smartTargets`. Which card it takes is still by attack and life, so it prefers a unit (Holy Knight) to a spell (Radiant Light); choosing by what the bot can pay for and use is a next step.
-   **Herders on a full battlefield** (2026-12-21, from nosuchmethod's games): Bound Soul played Raptor Herder twice into the last space on its battlefield and got no Raptor Hatchling. Without `playerTargets` a summon looked for room on the battlefield as it was, before the herder took the space, so the scorer counted the hatchling. It now looks for room in its model of the board, as `playerTargets` did, for every profile.
-   **Conjured alterations run out** (2026-12-24, seen while fixing payoffCosts): Bound Soul used Rin Northfell's Ice Buff with none left in its conjuration pile, spending its side action on nothing. The engine allows it, and the scorer could not rank the target, so it scored the flat 1. An ability that only attaches a conjured alteration the pile has none of now counts as doing nothing, for every profile (also Harold Westraven, Lulu Firstone's spark, Botanist, Gravity Training, Chant of Erosion, Clashing Tempers).
-   **Shadow Spirit's Trickery** (2026-12-24, seen while fixing Keepsake): the spirit gives its number of dice as a function, which the dice prompt read as a number, so Bound Soul never lowered a die with it. The prompt now works the number out, for every profile.
-   **Guarding, Hunter's Mark and paired targets** (2026-12-29, from nosuchmethod's games): three bug fixes, for every profile, not benchmarked. Bound Soul put Pride on nosuchmethod's Silver Snake, as `preventGuard` counted against its unit; it now helps it. It took a unit with Hunter's Mark to take normal damage, and expected the phoenixborn to guard it, so Cerulean Diver never killed a marked False Demon. It played Fork Lightning and chose no targets, as the first of its two has no game action of its own. Still to do from the same games: use Hunter's Mark only when an attack or damage can follow that turn (its score is a flat 2, and the only copy stays on its unit); value Resonance by what the focus gives (0.35 for Cerulean Diver's book, and Harold's ability takes the side action first); plan a removal spell with an attack (Holy Knight and Fork Lightning would have killed the snake), and count what the opponent's units give when destroyed (each Gilder killed put a token on it).
-   **First five dice and Scrawler** (2026-12-29, from Schmendrix's games): with Hope Everthorn, Bound Soul chose a first five that took 7 of its 10 dice, ability included, with Master Vampire left in the deck (`firstFiveDice`), and its first unit was a Scrawler with nothing to exhaust (`summonedAbilities`). In the same game it used Hope's Duplicate on that Scrawler, which had to exhaust a Scrawler, and the copy was destroyed at the end of the turn: the scorer could not read the ability and scored a flat 1. A copy now counts only for what it does this turn (`turnCopies`). Not counted yet: a blocker the copy exhausts as it comes into play, in the attack it joins.
-   **Wide swings** (2026-12-29, from Schmendrix's games of 27 December): with Fiona Mercywind, Bound Soul swung all four of its units for 7 at a phoenixborn on 13 life, against two ready units and nine dice, and lost early the next round. `default` now counts the attackers' exhaustion while the opponent can still attack (the exhaustionBlocks experiment, left out on 2026-12-17 because players' attacks agreed with it less), by the user's choice. At that position it summons Frostback Bear instead. The experiment left the exhaustion out once the opponent had passed its main action; it now counts then too, as a pass is not final: when the bot attacks, the opponent has another turn. The benchmark figures are from before that.
-   **Short test of Schmendrix's fixes** (2026-12-29): `default` against itself with `firstFiveDice`, `summonedAbilities`, `attackerExhaustion` and `turnCopies` all off: 52% (157 of 300; 59 of 100 in close matchups), no stalls or errors, so no sign of a loss, and too few games to show a gain. It mostly measures `attackerExhaustion` and `summonedAbilities`: the six decks mark their first fives and none is Hope's. Still to measure: `firstFiveDice`, with `ffOwn` against `ffOwnCheapest`.
-   **Status tokens** (2027-01-02, from Brancus's games): Bound Soul used Koji Wolfcub's Accelerate Growth 15 times in six games against people, each time on Koji, as a status token helped any card and the policy took the one with the most attack and life. `statusTokens` puts it where it does something. Against `tokensAnywhere`: 51% over 1200 close Adventuring Party games (611 to 579); with a bot playing Koji in every game, 57% over 240 (The Shaman won 54% with it, 40% without) and 58% over 224 (Koji OCB 44%, 28%).
-   **Recollect** (2027-01-02, seen in the statusTokens benchmark): playing Recollect ended the bot's game with an error, as the policy read its `move` to hand before a target was set. The policy now reads it with each ready spell as the target and takes the one with the most copies in the discard pile; each copy counts as a card in hand, and with none the bot keeps Recollect, for every profile.
-   **Material** (ready dice plus dice in units): the leader won 48 to 61% of the players' games round by round, weak on its own.
-   **Ascendancy card data:** the unreleased Ascendancy alterations have no stats or text in their data, so they are read from their `whileAttached` effects. The Garden of Brilliance (10%) is still weak; its cards are in their own unreleased data file.

## Experiments

Results are the experiment's wins against the default of the time (Adventuring Party / Ascendancy unless named; "close" is the close-matchup set). Before 2026-12-17 the benchmark was 8 early precons, since dropped. Add a row for each new experiment; the settings are described in `docs/bot.md`.

### In default

| Date       | Setting                                                                                                              | Result                                                           |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 2026-12-16 | First version (profiles, BotCombat, ranked targets, meditation, BotAttackPlanner, BotEvaluation and BotActionScorer) | 79% against baseline                                             |
| 2026-12-16 | Reactions scored, dice kept back for a reaction spell                                                                | about 50%                                                        |
| 2026-12-17 | attackWeight                                                                                                         | 53% / 51%; attack agreement 13-16% to 26-29%                     |
| 2026-12-17 | meditateForRound                                                                                                     | 58% / 50%; meditation agreement 5% to 42%                        |
| 2026-12-17 | summonUses                                                                                                           | 51% / 51%; agreement 38% to 42%                                  |
| 2026-12-17 | areaEffects                                                                                                          | 51% / 51%                                                        |
| 2026-12-17 | pbDamageByLife and blockCost                                                                                         | 48% (762) / 51%; phoenixborn-attack agreement 20% to 35%         |
| 2026-12-18 | thenSteps                                                                                                            | 53% / 51% (close 57% / 55%)                                      |
| 2026-12-18 | drawValue 0.25                                                                                                       | 50% / 50%                                                        |
| 2026-12-18 | attachedEffects                                                                                                      | 51% / 59% (close Ascendancy 68%; Blacksand Syndicate 36% to 76%) |
| 2026-12-18 | resolveDice                                                                                                          | 50% / 51%                                                        |
| 2026-12-18 | meditateFromHand                                                                                                     | 51.4% over 2260 close games of all four sets                     |
| 2026-12-19 | lethalGuard                                                                                                          | 51% (short test)                                                 |
| 2026-12-19 | firstFive `choose`                                                                                                   | ffOwn against ffRandom: every deck gained (Rogue 52% to 90%)     |
| 2026-12-19 | sideUnitTempo (the user's choice: bots do not punish a unit played early)                                            | 50%; Warlock 27% to 37%                                          |
| 2026-12-19 | entersPlayAbilities, and `allyAbilityValue` without keyword abilities                                                | 49% / 49% close (on by the user's choice)                        |
| 2026-12-19 | booksFirst, round 1 only                                                                                             | 51% short, 51% close / 54% close; booksFirstAlways 50% / 51%     |
| 2026-12-20 | alterationActions                                                                                                    | 50% close / 52%                                                  |
| 2026-12-20 | discardCosts                                                                                                         | 50% close / 51%                                                  |
| 2026-12-20 | exhaustedTargetsLater                                                                                                | 50% close / 48% close                                            |
| 2026-12-20 | fleetingAlterations                                                                                                  | 49% close / 50% close (few decks have Massive Growth)            |
| 2026-12-20 | wastedDamageLater (on by the user's choice)                                                                          | 50% close / 50% close (the case is rare)                         |
| 2026-12-23 | groupTactics (nosuchmethod: 5 Raptor Hatchlings out and no attack; a bug fix)                                        | not benchmarked; `groupTacticsIgnored`                           |
| 2026-12-23 | focusAbilities (nosuchmethod: Resonance on Summon Vampire Bat Swarm; a bug fix)                                      | not benchmarked; `focusFlat`                                     |
| 2026-12-23 | powerPayoffs (nosuchmethod: focused Cerulean Diver book paid with class dice, no ping)                               | not benchmarked; `powerPayoffsIgnored`                           |
| 2026-12-23 | turnEffects (nosuchmethod: Full Moon after the main action; paired with an attack)                                   | not benchmarked; `turnEffectsFlat`                               |
| 2026-12-24 | payoffCosts (nosuchmethod: Shattering Fist discarded Ice Buff with nothing to wound)                                 | not benchmarked; `payoffIgnored`                                 |
| 2026-12-24 | opponentRerolls and tokenSpells (nosuchmethod: Keepsake never got a token)                                           | not benchmarked; `rerollsFlat`, `tokensIgnored`                  |
| 2026-12-29 | leavingUnits (nosuchmethod: attacks on exhausted Shade Prowlers)                                                     | not measured: no such units in the short test; `leavingFull`     |
| 2026-12-29 | firstFiveDice (Schmendrix: a first five of 7 dice); off: `ffCheapest`                                                | not benchmarked                                                  |
| 2026-12-29 | summonedAbilities (Schmendrix: Scrawler first); off: `summonedFlat`                                                  | not benchmarked                                                  |
| 2026-12-29 | attackerExhaustion 'blocks' (Schmendrix: wide swings); off: `exhaustionFree`                                         | 52% / 52% on 2026-12-17; not run again                           |
| 2026-12-29 | turnCopies (Schmendrix: Scrawler copied for nothing); off: `copiesFlat`                                              | not benchmarked                                                  |
| 2027-01-02 | statusTokens (Brancus: Koji put every token on himself); off: `tokensAnywhere`                                       | 51% close; 57% / 58% in Koji decks' games                        |

### Not in default

| Date       | Profile                                           | Result                                                                            |
| ---------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| 2026-12-16 | illusion                                          | about 50%: the die is rarely spare                                                |
| 2026-12-17 | unitAbilities                                     | 51% / 49%                                                                         |
| 2026-12-17 | meditateMore                                      | 51% / 50%                                                                         |
| 2026-12-17 | dicePowersMore                                    | 50% / 49%                                                                         |
| 2026-12-17 | attackValuable                                    | 50% / 51%                                                                         |
| 2026-12-17 | pbDamage2                                         | 50% / 49%; phoenixborn-attack agreement 20% to 33% (superseded by pbDamageByLife) |
| 2026-12-17 | attackerExhaustion (exhaustionBlocks: in default) | 52% / 52%; agreement down (35% to 21%, 29%)                                       |
| 2026-12-17 | jessaBurn                                         | neutral (Deck specialists)                                                        |
| 2026-12-18 | costDice                                          | 50% / 49%: the choice differs in about 1% of payments                             |
| 2026-12-18 | threat, threatHarm                                | level over 2260 close games                                                       |
| 2026-12-18 | controllerHarm (with playerTargets, fixedTargets) | 54% on the puppet decks (61% close), level elsewhere                              |
| 2026-12-18 | lowerOwnDice                                      | 51% close Red Rains / 51% close                                                   |
| 2026-12-18 | simMain                                           | 50% short, 51% close / 57% close; play-outs z -0.7                                |
| 2026-12-18 | simTurn                                           | 53% over 914 games (1.5 standard errors): a lean                                  |
| 2026-12-18 | diceTempo, diceTempo1, diceTempo2, diceAdvantage  | 50 to 52% (short); diceTempo2 matches the players' pace                           |
| 2026-12-19 | freeAttacks                                       | 48% close; agreement on unit attacks 21% to 39%, overall 43% to 40%               |
| 2026-12-19 | statSwap                                          | 54 to 55% on the decks with swap cards                                            |
