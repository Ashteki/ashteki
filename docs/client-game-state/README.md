# The game state a client receives

This guide is for building a new game board, such as one for phones. It covers what the server sends a player during a game, what the client sends back, and the example states in [snapshots/](snapshots/). You can design screens against those files before connecting anything.

The server decides everything. The client shows the state it is given, highlights what the player may click, and sends the click back. It never needs to know the rules. If a move is allowed, the state says so.

## How the existing client gets a game

1. The browser talks to the **lobby** over socket.io. When a game starts, the lobby sends a `handoff` message with the game node's address, a short-lived auth token and the game id.
2. The client opens a second socket.io connection to the **game node**, at path `/<node name>/socket.io`, with `token` and `deltas=1` in its query.
3. The game node sends `gamestate` (the full state, and a sequence number) once. After that it sends `gamestatepatch` (a jsondiffpatch delta, and the next sequence number) after every change. If a number is skipped, the client emits `requestgamestate` and gets the full state again. A client that leaves out `deltas=1` gets the full `gamestate` every time, with no sequence number.
4. The client sends moves with `socket.emit('game', <command>, ...args)` (see [Sending moves](#sending-moves)).

All of this is already done in [client/redux/actions/game.js](../../client/redux/actions/game.js) and [client/redux/actions/socket.js](../../client/redux/actions/socket.js). The result is in Redux at `state.lobby.currentGame`, always the full, patched state. The simplest way to build a new board is to read `currentGame` and send moves with `dispatch(sendGameMessage(command, ...args))`, as [GameBoard.jsx](../../client/Components/GameBoard/GameBoard.jsx) does. A new board doesn't need to touch sockets at all. The current board is chosen in [client/AppRoutes.jsx](../../client/AppRoutes.jsx) (`currentGame?.started ? <GameBoard /> ...`), which is where a mobile board could be swapped in.

[snapshots/deltas.json](snapshots/deltas.json) shows a full state and the six deltas that followed it over one turn.

## The state

Each snapshot file is `{ description, viewer, steps, state }`. `state` is exactly what `viewer` receives, so look at it from that player's side.

### Top level

| Field | What it is |
| --- | --- |
| `players` | an object keyed by player name: one entry for you, one for your opponent |
| `round`, `currentPhase` | `setup`, `prepare`, `playerturns`, `recovery` (and `dragon` for Dragonborn games) |
| `attack` | the attack in progress, or `null`: `target` (uuid), `isPBAttack`, `attackingPlayer`, and `battles`, each with `attacker`, `target`, `guard` (the blocker or guard) and `counter`, all as card uuids |
| `messages` | the game chat and log. Each has `mid` (increasing), `date` and `message`: an array of strings and objects (cards `{ name, ... }`, players, `{ alert: { type, message } }` for phase starts and warnings) |
| `cardLog` | the cards played and used, newest last: `{ type, obj, p }` |
| `winner` | the winner's name, once there is one |
| `manualMode`, `solo`, `isBot`, `isChimera`, `isDragonborn` | game modes. Chimera and Dragonborn games add a few fields (`ultimate`, `behaviour`, `chimeraPhase`...) |
| `spectators` | `{ id, name }` |

### A player (`players[name]`)

| Field | What it is |
| --- | --- |
| `name`, `user` (`username`, `avatar`, `settings`...) | who it is |
| `activePlayer` | whose turn it is |
| `firstPlayer` | who goes first this round |
| `connected`, `disconnected`, `left` | connection status |
| `phoenixborn` | a card (below), with `life`, `damage`, `guarded` (used its guard this round) |
| `cardPiles` | `cardsInPlay` (the battlefield), `spells` (the spellboard), `hand`, `discard`, `archives` (conjurations not in play), `purged`, and for your own player `deck` |
| `numDeckCards` | how many cards are in the deck (the opponent's deck isn't sent) |
| `dice` | the dice pool (below) |
| `actions` | `{ main, side }`: the actions still available this turn |
| `limitedPlayed` | how many limited cards have been played this round |
| `firstFive`, `diceHistory`, `deckData` | only for your own player |
| `optionSettings` | the player's game settings |

### A card

```json
{
  "id": "hammer-knight", "imageStub": "hammer-knight", "name": "Hammer Knight",
  "type": "Ally", "location": "play area", "uuid": "34d9…",
  "tokens": { "damage": 1, "exhaustion": 1 },
  "upgrades": [], "childCards": [], "dieUpgrades": [],
  "isAttacker": false, "isDefender": false, "isConjuration": false,
  "canPlay": true,
  "selectable": false, "selected": false, "unselectable": false
}
```

- `uuid` identifies the card in moves. `id` is the card's stub (its kind, not this copy).
- Image: `https://cdn.ashes.live/images/cards/<imageStub>.jpg`, unless `imageStub` already holds a file name or a URL (see `imageUrl` in [client/util.js](../../client/util.js)). The card text, attack, life and costs are on the image. The client also has the card data, keyed by stub, at `state.cards.cards` (from `/api/cards`).
- `tokens`: `damage`, `exhaustion` (an exhausted card), `status`, and a few others for particular cards.
- `upgrades` are alterations attached to the card (cards, each with the same fields). `dieUpgrades` are dice placed on it.
- `canPlay`: set in your turn on cards that can be played or used now.
- `type`: `Phoenixborn`, `Ally`, `Conjuration`, `Ready Spell`, `Action Spell`, `Reaction Spell`, `Alteration Spell`, `Conjured Alteration Spell`, and in Chimera and Dragonborn games `Aspect`, `Conjured Aspect`, `Conjured Reaction Spell` (Desrya's; those set aside are in her `purged` pile), `Chimera`, `Dragonborn`, `Behaviour`.
- `location`: `play area`, `spellboard`, `hand`, `discard`, `archives`, `deck`, `purged`.
- An opponent's hidden card (in hand, for example) has only `{ uuid, controller, location, facedown: true, isConjuration }`. Show it as a card back.
- `menu` holds manual-mode commands (move to a pile, add tokens). It isn't needed for normal play.

### A die

```json
{ "id": "ceremonial-magic", "uuid": "e49e…", "magic": "ceremonial", "level": "power",
  "exhausted": false, "canPlay": false, "selectable": false, "selected": false }
```

- `magic`: `ceremonial`, `charm`, `illusion`, `natural`, `divine`, `sympathy`, `time`, `astral`, `artifice`, `rage` (Chimera), `dragon` (Dragonborn).
- `level`: `power`, `class` or `basic`. `exhausted` means the die has been spent.
- The current board draws dice with the Phoenix Gamer dice font: class `phg-<magic>-<level>`, or `phg-basic-magic` for a basic side (see [DieIcon.jsx](../../client/Components/GameBoard/DieIcon.jsx)).
- `canPlay`: in your turn, a die whose power can be used now.

## Prompts

Your own player object also carries what the game is asking you. It appears twice, at the top of the player object and again as `promptState`:

| Field | What it is |
| --- | --- |
| `promptTitle` | what the prompt is about, usually a card name or a phase (`Play phase`, `Attack`, `Meditate`, `Recovery phase`). Missing while you wait |
| `menuTitle` | the question. Either a string, or `{ text, values }` to fill in: `{ "text": "Play {{card}}:", "values": { "card": "Anguish" } }` |
| `buttons` | the answers that are buttons (below) |
| `selectCard`, `selectDie` | true when the answer is a click on a card or die |
| `diceReq` | when paying dice: what the cost needs, e.g. `[{ "count": 2, "level": "basic", "magic": null }]` |
| `controls` | extras to show: `targeting` (the card being used, `source`, and its `targets`), `options-select` (a drop-down whose options are buttons), `behaviour` (Chimera) |
| `canSelectDeck` | your deck can be clicked |
| `showAlert`, `timerLength` | draw attention to the prompt. When `timerLength` is set and a button has `timer: true`, the current board counts down and then passes (`menuButton` with `null, uuid, 'pass'`; see [ActivePlayerPrompt.jsx](../../client/Components/GameBoard/ActivePlayerPrompt.jsx)) |

The opponent's object has no prompt fields. "Waiting for opponent" is your `menuTitle` while they decide.

**Which cards and dice to highlight:** every card and die in the state has `selectable` (it may be clicked now), `selected` (it has been chosen) and `unselectable` (a selection is open and this isn't part of it). The board doesn't need to work out targets itself. This applies to cards in every pile, the phoenixborns, dice in both pools, and `dieUpgrades`.

**A button:**

```json
{ "text": "End Turn", "arg": "done", "command": "menuButton", "uuid": "1628…", "disabled": false }
```

Send it back as `menuButton` with its `arg`, `uuid` and `method` (if it has one), unchanged. Some buttons stand for a card (`card` holds the card's summary, so it can be shown as a picture). Disabled buttons can be shown greyed out.

## Sending moves

With the existing client, call `dispatch(sendGameMessage(command, ...args))`. Underneath, this is `gameSocket.emit('game', command, ...args)`. The game node calls the game method of that name with your username first. These are the commands a board needs:

| Command and arguments | When |
| --- | --- |
| `cardClicked`, `card.uuid` | any click on a card: play or use it in your turn, choose it as a target or blocker, choose a card to meditate |
| `dieClicked`, `die.uuid` | any click on a die, yours or the opponent's: use its power, pay a cost, choose it |
| `menuButton`, `button.arg, button.uuid, button.method` | a prompt button |
| `pileClicked`, `source` | a click on a pile (`'deck'`, when `canSelectDeck`) |
| `cardAltClicked`, `card.uuid` | the alternative click (right click on the current board) |
| `chat`, `text` | a chat message |
| `concede` / `leavegame` | conceding, leaving |
| `drop`, `card.uuid, source, target` | manual mode: dragging a card between piles |
| `menuItemClick`, `card.uuid, menuItem` | manual mode: a card's menu |
| `toggleOptionSetting`, `name, value` | a game setting (`orderForcedAbilities`, `noAttackAlerts`...) |

The answer comes back as the next game state.

## The snapshots

Each file is one moment in the game, in order. The game is round 3 of Aradel Summergaard (player1) against Coal Roarkwin (player2). The boards have damage, exhaustion, an alteration (Root Armor on Frost Fang), conjurations, and dice of every level, some exhausted.

| File | Viewer | Situation | Where to look |
| --- | --- | --- | --- |
| 01-setup | player1 | choosing the first five before the game starts | own `cardPiles.deck` all `selectable`; buttons Start the Game, Clear first five |
| 02-main-turn | player1 | your turn | buttons Attack, Meditate, End Turn; `canPlay` on hand cards, spells and dice; `actions` |
| 03-opponent-turn | player2 | the same moment from the other side | `menuTitle` "Waiting for opponent"; player1's hand hidden |
| 04-card-menu | player1 | a card in hand clicked | `menuTitle` as `{ text, values }`; buttons Play this action, Cancel; `controls[0]` targeting |
| 05-pay-dice | player1 | paying the dice cost | `diceReq`; usable dice `selectable` |
| 06-pay-dice-chosen | player1 | two dice chosen | those dice `selected`; Done appears |
| 07-choose-target | player1 | choosing a target | the two phoenixborns `selectable` |
| 08-opponent-choice | player2 | the opponent must choose | buttons Discard, Take 2 wounds |
| 09-waiting-for-opponent | player1 | meanwhile | waiting |
| 10, 11 choose-opponent-dice | player1 | choosing the opponent's dice | player2's `dice` `selectable` and `selected` |
| 12-opponent-turn-waiting | player1 | the opponent's turn | waiting |
| 13-attack-target | player2 | attacking: what to attack | player1's phoenixborn and units `selectable` |
| 14-attack-attackers | player2 | choosing attackers | own units `selected` |
| 15-choose-blockers | player1 | being attacked | `attack.battles`; blockers `selectable`; attackers `isAttacker` |
| 16-choose-blockers-blocker | player1 | a blocker chosen, now the attacker it blocks | attackers `selectable` |
| 17-choose-blockers-done | player1 | one block set | `battles[0].guard` set |
| 18-choose-fight | player2 | the order fights resolve | attackers `selectable`, no buttons |
| 19-ability-cost-card | player2 | an ability's cost: discard a card | hand cards `selectable` |
| 20-ability-target | player2 | an ability's target | units on both sides `selectable` |
| 21-reaction | player1 | a reaction can be played | Angelic Rescue in hand `selectable`; button None |
| 22-reaction-waiting | player2 | waiting for the reaction | |
| 23-25 meditate | player1 | meditating: a card, then a die, then its face | buttons change at each step |
| 26-recovery-keep-dice | player1 | end of round: dice to keep | power dice already `selected`. In this prompt `selectCard` is true though dice are chosen, so go by the dice's own flags |
| 27-game-won | player1 | the game is over | `winner`; buttons Leave, Rematch |
| deltas.json | player1 | a full state and six deltas over one turn | jsondiffpatch format, arrays matched by uuid |

The snapshots come from [server/scripts/uiSnapshots.js](../../server/scripts/uiSnapshots.js), which plays these steps with the same test helpers as the card tests. To make new ones, add steps there and run:

```bash
node server/scripts/uiSnapshots.js            # writes docs/client-game-state/snapshots/
```

Card and die uuids are random, so every run gives new ones.

## Working against a real game

To play real games locally (see the project README and [docs/mobile-testing.md](../mobile-testing.md) for trying it on a phone):

```bash
docker compose up -d       # MongoDB and Redis
npm install
npm start                  # the lobby and client, http://localhost:4000
npm run game               # a game node
```

Register an account (no activation is needed locally), build or import a deck, and start a game against the bot. You won't need a second person.
