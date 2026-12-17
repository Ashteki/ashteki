# Undo turn: plan

Status: proposal, nothing built yet.

## Goal

A player can take back their turn. In a game against another person, the opponent must agree.
In solo, Chimera, Dragonborn and bot games, the player can undo freely. Information seen during
the undone turn (cards drawn, dice rolled, cards exposed) stays known. That is the accepted cost
of asking for an undo or agreeing to one.

## Why not snapshots

The engine can't copy its state and restore it:

- The state is a graph of live objects. Abilities are closures, and lasting effects and triggered
  abilities are listeners on the game's event emitter (`effectengine.js`, `eventregistrar.js`).
- Half-finished work lives in the pipeline as queued steps, prompts and nested event windows.
- Game actions change state directly and have no inverse. The only rollback is the hand-written
  cost refund in `abilityresolver.js`.
- `ReplayPosition` shows how much is lost when a position is rebuilt from what's visible:
  lasting effects, cards under cards, ability limits used and event history.

## Approach: record the inputs, then rebuild

The game is deterministic if its random numbers are seeded. Record the seed and every input. To
undo, build a fresh game from the same details and seed, replay the inputs up to the start of the
turn being undone, and put the rebuilt game in place of the old one. The engine builds every
object and listener itself, so nothing needs cloning.

The engine is synchronous (no async code in `server/game` outside the solo folder). Each input
runs to completion before the game node handles anything else, so several games on one node
don't interfere with each other's random numbers. The exception is a global `Math.random`
replacement (see D7).

## Key decisions

| # | Decision | Options | Recommendation |
|---|----------|---------|----------------|
| **D1** | **What can be undone** | (a) the current turn only; (b) also your last turn, until the opponent has done anything in theirs; (c) any number of turns | **(b)**. The usual mistake is noticed just after ending the turn. Never across a round boundary: the prepare phase rolls dice and draws cards. |
| **D2** | **Which games allow undo** | Games between people with the opponent's consent; solo and bot games freely; ranked and league games: allowed with consent, off, or a lobby option | Consent in all games between people. **Ranked and league games need your decision.** A game option ("allow undo"), set when the game is created, would leave it to the players. |
| **D3** | **Random numbers after an undo** | Keep the same sequence, or reseed | **Reseed.** With the same sequence, a player knows what a roll will show and can replay the turn until it suits them. The new seed is recorded in the log, so later rebuilds stay exact. The order of the deck is game state, so a card drawn in the undone turn is still on top. |
| **D4** | **The chat log** | Rebuild it from the replay, or keep the undone turn's messages | **Keep them** and add "P1 undid their turn (agreed by P2)", so the record shows what was seen. The card log (`gameLog`) and stats come from the rebuilt game. |
| **D5** | **Clocks and time limits** | Wind back, or keep the time used | **Keep the time used.** |
| **D6** | **Limits on undo** | Unlimited; a number per game; a number per turn | Unlimited in solo games. Between people, consent is the limit, but once per turn stops the request being used to pester. |
| **D7** | **How the random numbers are seeded** | (a) each game has its own generator (`game.random()`, `game.shuffle()`) and every random call goes through it; (b) swap `Math.random` for the game's generator around each piece of game code | **(a).** (b) breaks silently if a single way into the game code is missed (messages, setup, the time-limit timer, disconnects). An ESLint rule enforces (a). |
| **D8** | **Card, die and prompt ids** | A counter, or random ids from the game's generator | **From the generator.** Ids come from `crypto.randomUUID()` (`GameObject.js`, `uiprompt.js`), so a rebuild gives new ids and the recorded clicks no longer match. A counter would leak information, because hidden cards send their id (`CardStateWriter.getRestrictedSummary`) and counter ids would follow deck order. The seed never goes to a client. |
| **D9** | **Rebuild into a new `Game` or the existing one** | New object swapped in, or reset the existing one in place | **New object.** Move the player sockets, spectators, clocks and the `onTimeExpired` handler to it, then send everyone a full `gamestate` (both the delta clients and the Unity app). |
| **D10** | **Undo once the game is won** | Allow or not | **Not allowed.** The result has already gone to the lobby. |
| **D11** | **Unity mobile app** | Give it the undo request and consent prompt, or web client only at first | It already handles a full `gamestate`. Show the consent prompt as an ordinary prompt so the app needs no change. The button to request an undo can come later. |

## Stages

Each stage can be released on its own. Stages 1 to 3 change nothing players can see.

### 1. Seeded random numbers and ids (D7, D8)

- Give `Game` a seeded generator. The seed comes from `crypto` at creation and is kept on the game,
  never sent to clients. Add `game.random()`, `game.randomInt(n)`, `game.shuffle(list)` and
  `game.newId()`.
- Send the random call sites through it: `dice.js`, `player.js` (deck and hand shuffles),
  `RandomDiscardAction`, `RandomExposeAction`, `RandomExposeDiscardAction`, `AbilityTargetCard`,
  `VolleyOfArrows`, `BotTargetCardStrategy`, `DragonbornPlayer`.
- Make `GameObject` and `UiPrompt` take their ids from `game.newId()`.
- Add an ESLint rule (`no-restricted-properties` / `no-restricted-syntax`) banning `Math.random`,
  `_.shuffle` and `randomUUID` under `server/game`.
- `botGames.js --seed` then sets the game's seed instead of replacing `Math.random`.

### 2. Input log

- Record inputs in `Game` rather than in `gameserver.js`, so `BotGameRunner` games record them as
  well. Each entry holds the method (`menuButton`, `cardClicked`, `dieClicked`, `cardAltClicked`,
  `pileClicked`, `chat`, including manual commands, `concede`, and the rest that
  `onGameMessage` can reach), the player, and the arguments.
- Also record the inputs that don't come from a message: time expiry, leaving or disconnecting
  when that ends the game, and a reseed (D3).
- Bot answers need no recording: with seeded random numbers, the bots make the same choices
  again.
- Mark each turn start (the active player's action window opening with an empty pipeline) with
  the log position and a hash of the full game state.

### 3. Rebuild, and proof that it's deterministic

- `Game.rebuild(details, seed, log, upTo)` creates a game, selects the decks, initialises it and
  replays the log up to the given entry.
- Test: play bot games (the aparty decks, every seat) while recording, rebuild each one, and
  compare the state hash at every turn start. Make it a spec plus an option on `botGames.js`.
  Any difference is a random source or a time dependence that still needs fixing.
- Measure how long a rebuild takes for a long game.
- Safety net in production: when the rebuilt game's hash at the target turn start doesn't match
  the recorded one, refuse the undo, tell the players, and report it to Sentry.

### 4. Undo turn (D1–D6, D9, D10)

- `game.requestUndo(username)`: check the request is allowed (D1, D2, D6, D10), then prompt the
  opponent, or go straight ahead in solo games.
- On agreement: rebuild to the turn start, add a reseed entry, swap the game in on the game node,
  keep the old chat messages, add the undo message, and send a full state to everyone.
- Tests: an undo restores the board, hand, dice, tokens, effects and ability limits; refused
  requests; no undo across a round boundary or after the game ends; the dice and draws after a
  reseed differ from those before it; spectators and both kinds of client get the new state.

### 5. Client

- An "Undo turn" button (menu or game controls) for the player who may undo now. The opponent
  answers an ordinary prompt (D11).
- Update `CLAUDE.md` (architecture: the input log, seeding and undo) and remove this plan or mark
  it done.

## Risks

- **A random or time-dependent source is missed**, and rebuilds quietly come out different.
  Covered by the ESLint rule, the bot-game determinism test and the hash check before every undo.
- **Rebuild time on a busy node.** A rebuild is synchronous and pauses the node's other games.
  Measure it in stage 3. If it's too slow, keep a rebuilt copy of the game at the current turn
  start, so an undo only replays one turn. That costs memory and the CPU time to keep the copy
  up to date.
- **Engine changes between deploys.** A rebuild uses the code running now. A deploy ends running
  games, so an input log never outlives the code that recorded it.
