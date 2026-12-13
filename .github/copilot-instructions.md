# Copilot instructions for the Ashteki repo

Ashteki is a browser-based implementation of the Ashes Reborn / Ashes Ascendancy card game (ashteki.com). It is a fork of Keyteki, with some code brought in from Ringteki. Node.js server (Express, socket.io, MongoDB via monk, Redis), React 19 + Redux client built with Vite.

See also `CLAUDE.md` at the repo root, which covers the same ground.

## Quick start (dev)

- Install: `npm install`
- Needs MongoDB and Redis (`docker-compose up` provides both). Put config overrides in `config/local.json5`; defaults are in `config/default.json5`.
- Import precons (one-time, or to refresh): `node server/scripts/importprecons`. Card data is read from `data/cards/` at lobby startup; there is no import.
- Run the lobby: `npm start` (runs `node .`, port 4000; serves the client through Vite middleware unless `NODE_ENV=production`)
- Run a game node: `npm run game` (`node server/gamenode`). Both processes are needed to play games locally.

## Scripts (package.json)

- `start`: lobby server
- `game`: game node
- `build`: `npm install && vite build` → `dist/`
- `test`: Jasmine (`jasmine.json`, specs in `test/**/*spec.js`)
  - One file: `npx cross-env JASMINE_CONFIG_PATH=./jasmine.json jasmine test/server/cards/Absorption.spec.js`
  - By name: add `--filter="Absorption"`
- `lint` / `lint:js:fix`: ESLint with Prettier

CI (`.github/workflows/node.js.yml`) runs on Node 22: `npm ci`, `npm run build`, `npm test`.

## Architecture

- **Lobby** (`index.js` → `server/index.js`): the Express app is in `server/lobbyserver.js` (passport JWT auth with Bearer tokens, REST API in `server/api/`, static files, Vite dev middleware via `server/vite-dev.mjs`). `server/lobby.js` handles lobby sockets, pending games and chat. `server/gamerouter.js` sends games to game nodes over **Redis pub/sub**.
- **Game node** (`server/gamenode/`): `gameserver.js` receives games from Redis, runs the engine and talks to players directly over socket.io. `*StateWriter.js` serialize state for clients.
- **Services** (`server/services/`): MongoDB access (`Ashes*Service.js`) and `ConfigService`. Read config through `ConfigService`; never hardcode connection strings.
- **Client** (`client/`): Redux store in `client/redux/`, routes in `AppRoutes.jsx`, pages in `client/pages/`, components in `client/Components/` (game UI in `GameBoard/`), SCSS, i18next (`client/locales/`). Entry point: `index.html` → `client/index.jsx`.

## Game engine (`server/game/`)

- `game.js` runs a step pipeline (`gamepipeline.js`, `gamesteps/`): setup, then the phases in `gamesteps/main/` (Prepare, PlayerTurns, Recovery, plus Dragon for Dragonborn). Attacks are in `gamesteps/AttackFlow.js` and `BattleStep.js`.
- The ability DSL (`abilitydsl.js`) gives cards `ability.actions` (`GameActions/`), `ability.costs` (`costs.js`), `ability.effects` (`effects.js`, `Effects/`) and `ability.limit`.
- `docs/damage-events.md` describes the nested event order of damage resolution.
- Solo/PvE opponents (Chimera, Dragonborn, bots) are in `game/solo/`.
- Shared enums (`CardType`, `Location`, `BattlefieldTypes`, `Level`, `Magic`, ...) are in `server/constants.js`. Use these instead of string literals.

## Implementing cards

- Card data is in `data/cards/*.json`, keyed by `stub`. Precon decks are in `data/decks/`.
- Implementations go in `server/game/cards/<Set>/<PascalName>.js`. Each one extends `Card` (`../../Card.js`) and overrides `setupCardAbilities(ability)`, calling `this.play`, `this.action`, `this.reaction`, `this.persistentEffect` and so on. Set `X.id = '<stub>'`. `cards/index.js` loads every subfolder automatically.
- Copy patterns from existing cards with similar abilities. `docs/implementing-cards.md` and `docs/card_tutorial.md` are left over from Ringteki/Keyteki, so use them only for general concepts.

## Tests

- Card tests are in `test/server/cards/<Name>.spec.js`. Engine and rules tests are in `test/server/`.
- `this.setupTest({ player1: { phoenixborn, inPlay, hand, deck, spellboard, dicepool }, player2: {...} })` builds a game. Cards become camelCase properties (`this.moltenGold`). `this.player1` / `this.player2` are interaction wrappers (`test/helpers/playerinteractionwrapper.js`) with `clickPrompt`, `clickCard`, `clickDie`, `clickDone`, `play`, `endTurn` and others. Custom matchers are in `test/helpers/integrationhelper.js`.
- Game engine changes are not accepted without tests that cover them.

## Conventions

- CommonJS on the server and in tests. ESM/JSX in the client.
- Prettier: 4-space indent, 100-column lines, single quotes (JSX too), no trailing commas. Code must pass `npm run lint` with no errors.
- One card per file, with the file named after the card in PascalCase.
- When changing APIs, update `server/api/` and check the callers in `client/redux/` and the components.
