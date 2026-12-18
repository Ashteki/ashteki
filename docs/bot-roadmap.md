# Ashteki bot: assessment and roadmap

Started 2026-12-16; simplified 2026-12-17 (the original assessment, architecture plan and first increments are done and in git history; CLAUDE.md describes how the bot works now). Keep it up to date as bot work lands: a row in the progress log, and the Next list.

## Measuring a change

A change sits behind a `BotProfile` setting and is measured head to head against the current default (`botGames.js --bot1 <experiment> --bot2 default`):

1. Short test: `--round-robin --group aparty --decks 6 --repeat 5 --seed 1` (300 games, about a minute).
2. Full: `--round-robin --group aparty --seed 1` (1200 games) and `--round-robin --group ascendancy --repeat 10 --seed 1` (600 games). Runs stop after `--max-minutes` (default 10).

Over 1200 games the margin of error is about 3 points either way, so changes that alter few decisions cannot show. Two measures that need no win-rate run:

- **Pace** (`gamePace.js --bots`): dice spent, meditations, spellboard uses, attacks and the board, round by round, the players' replays against bots on the same decks.
- **Agreement** (`botAgreement.js`): the bot's first step at each replay turn start against the player's, by kind of step, round, plan and player; `--versus <profile>` counts the positions where two profiles choose differently.
- **Play-outs** (`replayPlayouts.js --bot <experiment> --versus default`): each replay turn start rebuilt and played to the end twice with the same seed, the player to move played by the experiment in one game and by default in the other, the opponent by default in both. The seat's wins are compared as pairs: the two games play out the same until the profiles choose differently, so only the positions where the results differ count (gains against losses, with a sign test z). By the player's step, the seat's board lead and round. The positions are the players' boards, not those bots reach against each other; the opponent is still a bot. About 120 pairs a minute (1620 positions): a 10-minute run covers about 1100.
- **Games against people** (`GET /api/bot/games`): set `BOT_PROFILES` (e.g. `{"default":1,"pbFlat":1}`) on the lobby and each game against the lobby bot plays a profile chosen at random by weight; the endpoint gives the bot's wins by profile and version. The only measure of play against people, but the player base is small, so it gathers slowly: keep one experiment at a time against default, and read it alongside the play-outs. Not started yet (BOT_PROFILES unset: every bot plays default).

Replays: 27 games by top players from a recent constructed competition are in `data/replays/` (ignored by git: the file names hold player names; players are pseudonyms P01 to P15). Each holds the game state at every turn start, ability, attack and battle, with both hands, deck lists, dice and chat. Only turn starts can be compared: there is no snapshot between a step and the next.

## Where the bot stands (2026-12-17)

Bot games last about 4 rounds; the replays average 3.7, so the short games are real, not bots racing. Deck win rates are wide (Adventuring Party: The Witch 91% to The Illusionist 4%): decks whose plan pays off over several rounds (ready spells, Focus, status tokens, allies dying) lose, and ready-spell count correlates -0.47 with win rate. The Garden of Brilliance (1%) may be a card data problem: its cards are in their own unreleased data file.

Against the players on the same decks the bot now spends about 8 of 10 dice a round (players 9), meditates 0.7 times a round (players 1.2), uses its spellboard about as often, and attacks 1.3 times in round 1 (players 2.1). Agreement with the players' first step is 42%. It builds a wider board than players (3.2 units against 1.8 at the end of round 2). Against another bot it turns a board lead into damage as players do, but at the players' positions it attacks the phoenixborn less (Converting battlefield advantage, below).

Why most experiments score 49 to 52%: the bot looks one action ahead, and much of what it values is a constant (effects the scorer cannot read score a flat 1), so a change to one constant moves a handful of decisions.

## Next

**Current: converting battlefield advantage to phoenixborn damage.** See the section below. To test soon: priorities by life totals and strike wide (its next steps 2 and 3), and the damage-threat model for sequencing units (Player advice).

1. **Value what the dice buy** (the user's B, 2026-12-17). summonUses is the first step. Still to score: dice-changing cards (Accelerate, Magic Syphon, Rose Gardener), readying exhausted spells (Gates Thrown Open).
2. **Attack and action on one scale.** The attack score (BotAttackPlanner's unit values) and the action score (change to BotEvaluation) are different measures, compared through `attackWeight`.
3. **Scorer coverage:** (a) done: `botGames.js --coverage` (`BotCoverage`); first counts in the progress log, 2026-12-18. The commonest gaps: `then` steps left out (19 cards in each group, a third of the Ascendancy scorings), targets the policy cannot rank (attach, changeDie, resolveDie), choices on a player (ChooseGameAction, ConditionalAction, discard), and a harmful first step paying for a `then` (Blood Chains, Brennen, summons that sacrifice). `then` steps: read since thenSteps (on in default, 2026-12-18). (b) readers for the commonest: `then` steps, cancels (`changeEvent`), player targets and choices, status tokens, dice actions; (c) perhaps read the events an action builds (`getEventArray`) instead of action names; (d) per-card hints.
4. **A time horizon in the evaluation:** value ready spells, status-token spells, card draw and an ally's death that feeds a token spell over the rounds left (as summonUses does for summons); race when the opponent is low or the bot loses the long game, build when ahead (Win plans, below).
5. **Ascendancy dice:** value hosted dice in the evaluation; keep a die on its power side when a hosted-die ability wants it; the time, artifice and ceremonial powers.
6. **Unit abilities by what they do** (unitAbilities only counts them): damage prevention in `BotCombat.fight()`, abilities valued with the scorer's readers, drawbacks (Fearful, Bound) counted against the unit, spent abilities discounted.
7. **Evaluation gaps** (from Ashes Game Story, below): units that harm their controller (Blood Puppet, Weeping Spirit) valued as negative; alterations on units (Spark, Ice Buff; Fade Away, Playtime).
8. **Economy:** pin dice the hand can use; a first five (2 or 3 ready spells, a big ally, a flex slot); class dice for raises (the die strategy picks only basic dice).
9. **Agreement, further:** targets of steps, attackers and blocks (from the attack snapshots), first fives.
10. **Draw engines:** `drawValue` (0.25 a card drawn) suits most decks; a deck whose core engine is card draw would want more, in a deck specialist profile.
11. **Leftovers:** the remaining `isBot` branches in the engine (warnings, "may" choices, dice matching) behind BotChoicePolicy; a random-option baseline; prove or drop pbGuardTrades.

## Converting battlefield advantage

(Opened 2026-12-17.) The question: why bots don't turn a battlefield advantage into phoenixborn damage as players do.

**Bot against bot, they do.** Measured from the snapshots (board = attack + life left of each side's units at the start of a round, damage dealt to the opposing phoenixborn that round), the players' replays against bots on the same decks: players deal 0.08 damage a round per point of board lead, bots 0.07; with a lead of 10 or more, 4.7 a round against 4.1 (21 and 37 player-rounds: small samples). Bots attack the phoenixborn with more units at once (2.8 against 1.7) and get more through (3.0 damage an attack against 1.7). Defending, players block more than bots (61% of the blocks they could make against a non-lethal phoenixborn attack, bots 46%) and guard with the phoenixborn less (28% of unit attacks, bots 39%). So bots build wide boards (3.2 units at the end of round 2, players 1.8) on both sides, and the damage per round comes out like the players'.

**At the players' positions, they don't.** At the 95 turn starts where a player attacked the phoenixborn, the bot attacked it at 20% (agreement; 26 to 29% before summonUses went into default). What it did instead (a diagnostic run on the positions):

| Why the bot did not attack | Positions |
| --- | --- |
| It attacks | 23 |
| A main action scored more than the attack | 31 |
| It meditates for the round first (meditateForRound) | 14 |
| No attack scored above 0 | 13 |
| A side action first (it may attack after) | 9 |
| No unit could attack | 5 |

- **A summon outscores the attack.** Most of the 31 are summons scored 4.6 to 8.2 against two- or three-unit phoenixborn attacks scored 2 to 6.5: Summon Ruby Cobra (4.6) over a 4-damage attack with the opponent having no units; Summon Thunder Hulk (8.2) over 3 damage with the opponent on 9 life. BotAttackPlanner counts one damage to the phoenixborn as 1, the same as one point of a unit's attack or life (`pbDamageWeight`), and flat whatever the life left. BotEvaluation, which scores the actions, values a life point at 1 + 4/n (about 1.3 at full life, 2 or more near the end), so the two scales disagree most when the opponent is low.
- **No attack above 0.** The planner assumes the defender blocks whenever the fight is worth it or the blocker is worth less than the damage. Players often did not block (Old Salt 2/2 attacked past an untouched Shade Prowler 2/3; Swift Messenger past Silver Snake 0/5): a blocker counters and exhausts, so it cannot attack later that round. Players also attack with 0-attack units (three Prism Tetras), which the planner leaves out.

**Experiment pbDamage2** (each phoenixborn damage worth 2 in the planner): agreement where players attacked the phoenixborn 20% to 33% (1.5: 28%, 3: 39%), overall unchanged at 41 to 42%; against default 50% over 1200 Adventuring Party games, 49% over 600 Ascendancy games. Like other experiments, the bot-against-bot benchmark cannot tell: both sides convert alike, so the gap shows only against players.

**Experiments pbLife and blockCost** (2026-12-17). pbLife values phoenixborn damage in the planner by the evaluation's `lifeValue` (1 + 4/n for the nth point from the bottom), so attacks and actions are on one scale and the same damage is worth more as the phoenixborn gets low. blockCost changes the planner's block simulation: the defender blocks only when the block gains more than it costs, on the evaluation's scale (the damage stopped and the attacker if it dies, against the blocker if it dies, or else the damage it takes and the quarter of its value an exhausted unit gives up), always blocking a lethal attack; what a surviving block costs the defender counts for the attack. pbLifeBlockCost has both.

| Profile | Agreement where players attacked the phoenixborn | Overall | Differs from default | Adventuring Party | Ascendancy |
| --- | --- | --- | --- | --- | --- |
| default | 20% | 42% | | | |
| pbLife | 27% | 42% | 46 positions | 49% (1200) | 49% (600) |
| blockCost | 24% | 42% | 13 positions | not run | not run |
| pbLifeBlockCost | 35% | 42% | 73 positions | 48% (762, cut short) | 51% (600) |

pbLifeBlockCost's two settings went into default (the user's choice, 2026-12-17); attackFlat keeps the planner as it was, pbFlat and blocksFree turn off one each. Old Salt (2/2) attacking past Shade Prowler (2/3), from the first look, is still expected to be blocked: the block kills the attacker for 2 damage, so players' choice there is not explained by its cost.

**Experiment attackerExhaustion** (2026-12-17): the planner counts what attacking costs the bot's own units that survive, as the evaluation would: the damage dealt back and a quarter of the value left for exhaustion; in a unit attack the same cost to a surviving target, so damaging a unit without killing it now scores. It moves the bot away from players: agreement where they attacked the phoenixborn 35% to 21%, unit attacks 20% to 17%, overall 42% unchanged (differs from default at 73 positions); 52% over 300 short-test games, 52% over 600 Ascendancy games (the full Adventuring Party run was not completed). Attacking is how a unit earns its value for the round, so the evaluation's exhaustion discount overstates the cost: what exhaustion takes is the blocks and guards it could make in the opponent's remaining turns this round.

**Experiment exhaustionBlocks** (2026-12-17): attackerExhaustion counting the exhaustion only while it costs something this round (an attacker's while the opponent can still attack, a target's while the opponent has not passed). Phoenixborn-attack agreement 35% to 29%, unit attacks 20% to 17%, overall 42% (differs from default at 53 positions); not benchmarked. At a turn start the opponent has rarely passed, so the cost mostly stays. Players attack as if exhaustion costs the attacker nothing; counting it in any form so far moves the bot away from them, so the planner leaves it out.

Next steps to try:

1. A benchmark the gap can show in: built as play-outs (Measuring a change, above). First result (2026-12-17), default against attackFlat over 1065 positions: 50% to 50%, results differing at 131 (62 gains, 69 losses, z -0.6); no difference where the seat leads the board by 5 or more (10 gains, 15 losses). Only at the 68 positions where the player played an action spell does attackFlat do better (1 gain, 12 losses, z -3.1): worth a look, though with some 20 groups one may reach that by chance. Still to try: damage per board lead as the measure, rather than wins; an opponent that plays like the players.
2. **Priorities by life totals** (from [Combat Mastery 1](https://wiki.ashes.live/books/articles/page/combat-mastery-1-tips-to-improve-your-decision-making-in-ashes-reborn), a player's article, 2024). The bot picks an attacking priority and a defending priority, which can differ. By default it fights for the battlefield: unit attacks, guarding the biggest damage swing. Once the opponent is low, it attacks the phoenixborn. Once the bot is low, it protects its own phoenixborn. pbLife covers attacking in part, with a smooth curve rather than a switch. Defending has nothing like it: the test is to block and guard big attacks freely while the bot's own life is high (players block 61% of the time, bots 46%) and less once it is low. Measure by agreement on attacks, blocks and guards.
3. **Strike wide** (same article): when the bot has more ready attackers than the opponent has unexhausted units, at least one gets through, so it attacks the phoenixborn with all of them. That is a simpler trigger than the block simulation. Check it against the 95 positions where players attacked the phoenixborn.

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
- **Attack sooner with valuable units** (user), before cheap removal takes them (experiment attackValuable, no gain against bots, which may not use removal as players do). Cheap swarms are exposed to area damage (Mist Typhoon, 100 Blades, Nature's Wrath): not built; needs a model of the opponent's area damage, like `BotReactionThreat`. The bot's own area cards are scored by what they hit (areaEffects, on in default).
- **Sequence units around the opponent's damage** (from [Combat Mastery 2](https://wiki.ashes.live/books/articles/page/combat-mastery-2-tips-to-improve-your-decision-making-in-ashes-reborn), to test soon). Before summoning, count the damage the opponent can deal now: direct damage such as Water Blast and spells ready on their spellboard (Summon Gilder), and the attacks they have next turn. Then don't put out a unit whose life matches that damage, play cheap units first so they absorb the removal (Salamander Monk, Ritualist), attack with a unit before removal reaches it, and pass rather than give them a good trade. Built like `BotReactionThreat`, a damage-threat model would let the scorer discount a summon by its chance of dying before it acts. The same model would cover area damage (above) and is what attackValuable needs against bots. A guard cancels only one trade a round, so a summon that relies on guarding is weak against several attackers.
- **Removal** often needs its condition set up first: Fester after a frog ping, Farewell with X matching the unit's life (the bot pays X with one die). A phoenixborn with a small battlefield clears its own exhausted units (Self Sacrifice, Fear). The bot does neither: it scores one action at a time.
- **No mulligans; the prepare-phase discard is rarely worth it** (meditate the card instead), except for decks that bring a card type back from the discard pile.

## Win plans

| Plan | How it wins | Its units | What the bot should do |
| --- | --- | --- | --- |
| Battlefield | Wins fights, then unit attacks reach the phoenixborn | Many, the main threat | Trade well, attack units first, keep attackers alive |
| Burn | Direct damage to the phoenixborn (Molten Gold, Fire Archer) | Enough to block | Spend dice on phoenixborn damage; block and guard to survive |
| Fatigue | The opponent's deck runs out (Abundance, Orchid Dove) | Few, defensive | Make the opponent draw; hold off the battlefield |

The bot plays every deck as a battlefield deck. In the replays (`winPlans.js`, from the chat log): 18 battlefield wins, 3 burn, 6 mixed, none by fatigue. Burn comes from a few cards, mostly triggered by units dying (Jessa Na Ni's ability, Final Cry, Chant of Revenge, Sympathy Pain, Fire Archer; for Astrea Frost Bite, Mark of the Goddess, Eternity Flame), so a burn deck trades units to deal damage. P13 (Jessa Na Ni, the burn specialist) won 5 of 6, 64% of their damage as burn; P09 played Jessa too, 93% burn, and lost both games to battlefield. A deck's plan can be read from its own list; the opponent's only from what it has played (except in precon formats). Facing burn, pressure early; facing mill, avoid drawing extra cards.

## Deck specialists

A profile for one deck: the engine stays the same, and the profile turns on what that deck's plan needs. The first is `jessaBurn`, for P13's Jessa Na Ni burn deck (the same list in all 6 replays: Final Cry, Chant of Revenge, Summon Sleeping Widows, Sympathy Pain, Fear, Meteor, Fire Archer). Its setting `deathTriggers` counts what the bot's units dying would set off (`BotDeathTriggers`: Jessa's ability for any unit, Final Cry and Sleeping Widows for its own, Chant of Revenge's token for its own allies). Each is counted only while it can be used now (its location, its limit, the ready dice, one reaction spell a round). The board evaluation adds it for units the model destroys, and the defence adds it to each fight, so the bot chump blocks and trades for burn. The attack planner counts only the opposing units an attack kills (Jessa's ability). With other decks the profile plays as default.

Measuring: `botGames.js --replay-deck P13 --group replays` plays the deck against every other deck in the replays from both seats, and with two profiles prints wins by deck and profile. `replayPlayouts.js --player P13 --bot jessaBurn --versus default` plays on from Brancus's own turn starts.

First results (2026-12-17):

- **Ceiling:** the deck wins about 90% for either profile against default bots playing the players' decks, and 88% against the first Adventuring Party set. Bot opponents give little room for a difference to show.
- **Own attackers dying:** counting them in the attack planner hurt (z -3.7 in play-outs). The bot threw units into attacks for the burn and lost the board, mostly where it was behind by 5 or more. Left out.
- **As built:** neutral. Play-outs z +0.3 on two seeds (45 gains, 41 losses over 2880 pairs). Games against the replay decks: 504 against 503 of 560.

Next steps for it:

1. **Fear:** score its `then` chain (destroy your own unit, heal, discard theirs). Fear has 3 copies in the deck and now scores as unknown.
2. **Sympathy Pain:** value taking phoenixborn damage while it is in hand and payable. That pulls against chump blocking, so measure them together.
3. **Meteor's extra damage:** a `then` built by a function, not read.
4. **A stronger opponent:** to see more than ±1%. Candidates: the decks this one loses to (Tristan P15, Jessa P09, Rin P05), a mirror, or an opponent profile that plays like the players.
5. **Lobby:** choose the profile by the bot's deck, once a profile shows a gain.

## Ashes Game Story

[Ashes Game Story](https://schmendrix.github.io/Ashes-game-story/) ([source](https://github.com/schmendrix/Ashes-game-story)) charts a game from its chat log or replay: health, dice advantage (ready dice), battlefield value (dice cost of units, with hand-set values for conjurations, Blood Puppet and Weeping Spirit -1, Spark +1, Fade Away and Playtime -1), their sum as material, and state labels from who leads on dice and battlefield ("Unrealized Advantage": dice lead, even board; "Committed Advantage": board lead, even dice). Taken: the evaluation gaps (Next, item 7), and material as a replay measure (the board-lead measure under Converting battlefield advantage).

## Progress log

Benchmark results are the experiment's wins against the default of the time. Before 2026-12-17 the first benchmark was a file of 8 early precons ("precon games"), dropped because many are not effective decks.

| Date | Change | Result |
| --- | --- | --- |
| 2026-12-18 | resolveDice on in default (the user's choice); experiment resolveFlat keeps the old reading | 2326 specs |
| 2026-12-18 | Experiment resolveDice: a target that resolves dice's powers (`resolveDieAbility`: Maeve, Blessing of Lightning, Galewind Hawk, Arren, Gathering Clouds, Photovoltaics) is scored by the powers those dice would resolve (`die.getPowerDieAction`, with the card's `targetCard`/`targetCardType`, no costs), each tried on a copy of the board and those that do good taken, up to the target's number. A die placed on a unit or phoenixborn is read by what it does there: divine and charm dice's attack change (their `whileAttached` effects), an astral die's prevention as a point of life; artifice (charging a card) is still a flat bonus. Not read: a second die of a kind may pick the same unit as the first | 50% over 1200 Adventuring Party games, 51% over 600 Ascendancy games: few decisions change, as most of the Ascendancy cards resolve artifice dice. Coverage, both bots resolveDice: Adventuring Party short test, of 71 abilities and reactions usually unread 18 to 17, read 42 to 43 (Blessing of Lightning); Ascendancy, of 60, usually unread 14 to 9, read 33 to 37; scorings unread 18% to 14%. Left: changeDie targets, choices on a player, artifice dice (charged cards) |
| 2026-12-18 | attachedEffects on in default (the user's choice); experiment attachedFlat keeps the old judging | 2322 specs |
| 2026-12-18 | Experiment attachedEffects: an alteration with no printed stat change is judged (BotChoicePolicy) and scored (BotActionScorer) by the effects it gives its unit, read from its `whileAttached` effects (now marked `whileAttached` on the ability): attack and life changes, kept exhausted (Star Prison, Hostage; outweighs a small help), double damage and cannot be guarded (Hunter's Mark) against it, other known effects a flat bonus when they do what the bot wants for that unit. Text that destroys the unit (Fade Away) harms it and scores as removal. A die attach is judged by its die after its properties are set (Scrap Hound), scored flat. The unreleased Ascendancy alterations have no stats or text in their data, so before this the policy could not rank them and their plays scored a flat 1 | 51% over 1200 Adventuring Party games, 59% over 600 Ascendancy games (68% in close matchups): Blacksand Syndicate 36% to 76%, Eye of Oblivion 38% to 57%, The Spark of Invention 20% to 35%, The Garden of Brilliance 0% to 10%. Coverage, both bots attachedEffects: Adventuring Party short test, of 71 abilities and reactions usually unread 20 to 18, read 40 to 42; Ascendancy, of 61, usually unread 24 to 14, read 27 to 33, flat 2 to 6; scorings unread 24% to 18%. 2322 specs |
| 2026-12-18 | `drawValue` on in default (0.25 a card drawn, as a played card costs; the user: card draw is worth little in Ashes, a die is better spent on the board, unless draw is the deck's engine); experiment drawFull counts a drawn card as a card in hand (1). The bot keeps Particle Shield when the prevention saves nothing (spec no longer pending) | 50% over 1200 Adventuring Party games, 50% over 600 Ascendancy games; agreement 43% kind, 31% exact, unchanged; the two choose differently at 16 of 1578 positions. 2315 specs |
| 2026-12-18 | thenSteps on in default (the user's choice); experiment thenFlat keeps the old reading. When a `then` step a harmful first step pays for cannot be read (Rally the Troops' heal, built from the allies returned), the ability scores as unknown, as before. Particle Shield's spec for keeping it when the unit dies anyway is pending (Next: draw value) | Short test, 300 games: 54% against thenFlat. 2314 specs, 3 pending |
| 2026-12-18 | Experiment thenSteps: the scorer reads every `then` step as the engine resolves it, built as a `ThenAbility` so its targets have selectors, when the step before did something (or with `alwaysTriggers`) and its condition holds; a step built by a function is read from what the function gives. The step before's event (`preThenEvent`) is stood in for by its chosen card. Not read: a then target that depends on the step before having happened (Silence's exhausted unit is not yet exhausted), conditions on the event's details (Chained Creations, Snapseed) | 53% over 1200 Adventuring Party games (57% in close matchups), 51% over 600 Ascendancy games (55%). Coverage, both bots thenSteps: Adventuring Party short test, of 71 abilities and reactions usually unread 26 to 20, read 27 to 40; scorings unread 19% to 15%, partly 14% to 5%. Ascendancy, of 61, usually unread 27 to 24, read 20 to 27; scorings unread 26% to 24%, partly 18% to 8%. What is left is mostly targets the policy cannot rank (attach, resolveDie, changeDie) and choices on a player |
| 2026-12-18 | Scorer coverage count: `BotCoverage`, `botGames.js --coverage`. Each scoring of a card's action or reaction is recorded as read, flat (a lasting effect or alteration given a flat bonus), partly (some parts unread, or a `then` step left out) or unread (scores a flat 1), with what was not read; the report gives each card's usual outcome (the worst reached by half its scorings) | Default against default. Adventuring Party short test (6 decks, 300 games): 71 abilities and reactions scored, usually unread 26 (37%), partly 14, flat 4, read 27 (38%); 19% of scorings unread, 14% partly. Ascendancy (600 games): 60, usually unread 27 (45%), partly 11, flat 2, read 20 (33%); 26% unread, 18% partly. Allies and ready spells are read by fixed rules (an ally's abilities at a flat value each). Unread include Jericho, Fiona, Harold, Xander and Brennen's abilities, Reconfigure, Whirlwind, Photovoltaics, Kanna's ability, and most attach targets (Star Prison, Futility, Hostage, Lethal Blade) |
| 2026-12-17 | Deck specialist `jessaBurn` (see Deck specialists): `BotDeathTriggers` and the `deathTriggers` setting in the evaluation, defence and attack planner (kills only); `botGames.js --replay-deck` and `--group replays`, wins by deck and profile | Neutral: play-outs from P13's positions z +0.3 (two seeds), 504 / 503 of 560 games against the replay decks; counting own attackers' deaths z -3.7, left out. 2266 specs |
| 2026-12-17 | Recording games against people: config `botProfiles` (`BOT_PROFILES`) chooses each lobby bot's profile by weight; game records keep the bot's profile, stalls, first player, round and version; `GET /api/bot/games` summarises them (`BotLiveResults`) | Framework only: every bot still plays default |
| 2026-12-17 | Play-outs from the replays' positions: `ReplayPlayout`, `replayPlayouts.js` (`BotGameRunner.runToEnd`; `ReplayPosition` takes a profile per seat). Fixed on the way (69b5cf881): bots looped on Spear Master's token prompt (Reset forever), a bot's volley could hit one unit twice, Spear Volley never cleared its targets between rounds, Ember Heart crashed when a player took up nothing | default against attackFlat 50% / 50% over 1065 positions (z -0.6) |
| 2026-12-17 | Experiment exhaustionBlocks: attackerExhaustion's exhaustion counted only while the opponent can still attack (or, for a target, has not passed) | Phoenixborn-attack agreement 35% to 29%. Not benchmarked, not on |
| 2026-12-17 | Experiment attackerExhaustion: the attack planner counts a surviving attacker's damage taken and a quarter of its value for exhaustion, and the same for a surviving unit target. See Converting battlefield advantage | 52% (300, short test) / 52%; phoenixborn-attack agreement 35% to 21%. Not on |
| 2026-12-17 | pbDamageByLife and blockCost on in default (the user's choice); experiments attackFlat (both off), pbFlat, blocksFree. Default now attacks the phoenixborn where it expects a chump block that clears the way, and where a block would cost the defender more than the attacker lost | Phoenixborn-attack agreement 35% |
| 2026-12-17 | Experiments pbLife (`pbDamageByLife`: phoenixborn damage in the attack planner valued by the evaluation's `lifeValue`), blockCost (the planner's defender blocks only when the block gains more than it costs, a surviving blocker's damage and exhaustion counted) and pbLifeBlockCost (both). See Converting battlefield advantage | pbLife 49% / 49%, phoenixborn-attack agreement 20% to 27%; blockCost 24%; pbLifeBlockCost 48% (762 games) / 51%, 35%. Overall agreement 42% throughout |
| 2026-12-17 | areaEffects on in default (the user's choice); experiment areaFlat keeps the flat score | 2210 specs |
| 2026-12-17 | Experiment areaEffects: the scorer reads area effects (`orderedAoE` over `autoTarget`: Mist Typhoon, Nature's Wrath, Meteor, Judgment, Cataclysm), applying the effect to every card hit, its own units included, and follows the `then` chain around one (100 Blades, Rapture, Hurricane, Smoke Bomb; Mist Typhoon's draw). Before, they scored a flat 1 whatever they hit, so Molten Gold on a 2/2 beat Mist Typhoon killing two units. Not read: a `then` built by a function (Meteor's extra damage), Earthquake's 1 to the other units, Fork Lightning (two chosen targets) | 51% / 51%; agreement 42% kind, 30% exact (default 29%); the two differ at 41 of 1578 positions. 2210 specs |
| 2026-12-17 | Converting battlefield advantage, first look (see that section): measures of board lead against damage, blocks and guards, and why the bot did not attack where players attacked the phoenixborn. Experiment pbDamage2 (phoenixborn damage worth 2 in the attack planner). Bug fixed (3e2788a0c): the bot set one card, or none, for a multi-card target, crashing Rally the Troops (and Soulfire, Vengeance) | pbDamage2 50% / 49%; phoenixborn-attack agreement 20% to 33%. Bot games on the replays' decks now finish without errors. 2204 specs |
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
