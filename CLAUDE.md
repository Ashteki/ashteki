# CLAUDE.md

Ashteki: a browser-based implementation of the Ashes Reborn / Ashes Ascendancy card game (ashteki.com). It is a fork of Keyteki, with some code brought in from Ringteki. Node.js server, React client.

## Commands

```bash
npm install
npm test                      # Jasmine: all test/**/*spec.js (helpers in test/helpers load automatically)
npx jasmine --config=./jasmine.json test/server/cards/MoltenGold.spec.js   # one spec file
npx jasmine --config=./jasmine.json --filter="Absorption"                   # filter by describe/it text
npm run lint                  # ESLint over client/ server/ test/
npm run lint:js:fix           # autofix (Prettier runs through ESLint)
npm start                     # lobby server (node .), port 4000; serves the client through Vite middleware unless NODE_ENV=production
npm run game                  # a game node (node server/gamenode); needed to actually play games locally
npm run build                 # vite build -> dist/
npm run release               # deploy: server/scripts/release.js checks https://ashteki.com/api/status and asks first if games are running or waiting (or the check fails), then pushes master to master, gamenode1, gamenode_2 and lobby_prod (fast-forward only, all or nothing). Deploying ends games in progress. `npm run release -- --yes` skips the question
node server/scripts/user/makeSuperuser <username>
node server/scripts/botGames.js --matchups server/scripts/botMatchups.json --seed 1 --quiet   # bot benchmark: fixed precon pairs from both seats; wins by deck and matchup, stalls, errors. See the script's header for random games, --round-robin, --log and --summary. Add `--bot1 baseline --bot2 default` to compare profiles (each game is played with the profiles both ways round); `--round-robin --group aparty` (the community-made Adventuring Party decks, built to play each other) is the more balanced field
```

Running locally needs MongoDB and Redis (docker-compose.yml provides both). A second database, `leaguedb` (or `LEAGUEDB_URL`), holds the league pairings that `server/services/LeagueService.js` reads; in production it's the league bot's MongoDB Atlas database, so for local work point it at a local copy. Put config overrides in `config/local.json5`; `config/default.json5` holds the defaults and `config/custom-environment-variables.json5` maps environment variables. CI (`.github/workflows/node.js.yml`) runs on Node 22: `npm ci`, `npm run build`, `npm test`. `.node-version` pins Node 22 for the Render-hosted services (the server needs 22.12+ to `require()` the ESM-only `jsondiffpatch`).

`docs/mobile-testing.md` explains how to try a local server on a phone (USB port forwarding, or `GAMENODE_HOST` set to the computer's network address), with `LIVE_RELOAD=0` so Vite's live reload doesn't reload the page each time the phone's browser comes back from the background (`server/vite-dev.mjs`). The site is installable as a web app (`public/site.webmanifest`, linked from `index.html`). During a game the client keeps the screen on (`client/wakeLock.mjs`) and, when the page is visible again, checks the game socket is still alive (`client/socketResume.mjs`); the game socket retries forever and only reports `connectfailed` to the lobby if it never connected.

## Architecture

The app runs as two processes:

- **Lobby** (`index.js` → `server/index.js`): Express app in `server/lobbyserver.js` (passport JWT auth, REST API in `server/api/`, static files and Vite dev middleware via `server/vite-dev.mjs`). `server/index.js` creates the `Lobby` first and passes it to the API as `options.lobby`; the public `GET /api/status` (`server/api/status.js`) returns `{ runningGames, pendingGames }` from it. For deck bug reports, `GET /api/user/<username>/decks?name=<part of deck name>` (`server/api/user.js`, needs the `canManageUsers` permission) returns that user's decks exactly as stored; the production database is only reachable from the Render services, so this is the way to see a reported deck. `server/lobby.js` handles the lobby socket.io connections, pending games (`server/pendinggame.js`) and chat. `server/gamerouter.js` sends games to game nodes over **Redis pub/sub**.
- **Game node** (`server/gamenode/`): `gameserver.js` receives games from Redis, runs the engine, and talks to players directly over socket.io (with permessage-deflate compression). `*StateWriter.js` serialize the game state for clients. A socket that connects with `deltas=1` in its query (the web client does) gets the full state once (`gamestate`, with a sequence number), then only deltas (`gamestatepatch`, jsondiffpatch, made by `StateDiffer.js`). The client (`client/redux/actions/game.js`) applies them to its own copy and emits `requestgamestate` if it misses one. Other sockets get the full `gamestate` on every update, with no sequence number: the Unity mobile app (a separate repo) relies on that format. Set `LOG_STATE_SIZE` to log update sizes.
- **Services** (`server/services/`): MongoDB access through `monk` (`Ashes*Service.js`; card data is the exception, see Cards), `ConfigService` (wraps the `config` package; read config through it), `AzureStorageService` (images), `CardNameExtractor` (pulls card names out of chat logs for stats).
- **Version** (`server/version.js`): the `VERSION` env var or else the short git commit hash, worked out at startup. `vite.config.mjs` embeds the same value in the client. The lobby shows an "out of date" banner when a client's version differs from its own, and the game nodes use it as their Sentry release and the version they report to the lobby. Without `.git` the version is empty and the check is skipped.
- **Client** (`client/`): React 19, Redux (`client/redux/`: actions, reducers, middleware), react-router (`AppRoutes.jsx`), react-bootstrap, SCSS. The game UI is in `client/Components/GameBoard/`. Entry point: `index.html` → `client/index.jsx`.
- **Card size**: a user setting, `small`, `normal`, `large`, `x-large`, or `auto`, which `GameBoard.jsx` turns into the largest size that fits the board's measured space (`client/cardSizes.mjs`). That module holds card heights, alteration offsets, row padding and row widths copied or measured from the styles, so change it with them. The widths per layout count on the hand squeezing its cards together on a narrow board (`SquishableCardPanel.jsx`).

### Game engine (`server/game/`)

- `game.js` is the core object. It uses a step pipeline (`gamepipeline.js`, `gamesteps/`): setup (`gamesteps/setup/`), then phases in `gamesteps/main/` (Prepare → PlayerTurns → Recovery, plus DragonPhase for Dragonborn). Attacks are in `gamesteps/AttackFlow.js` and `BattleStep.js`. Prompts are `*prompt.js` classes.
- Abilities use a DSL (`abilitydsl.js`) that gives cards `ability.actions` (`GameActions/`, about 97 actions), `ability.costs` (`costs.js`, `Costs/`), `ability.effects` (`effects.js`, `Effects/`) and `ability.limit`.
- Events and windows: `Events/`, `eventregistrar.js`, `triggeredability.js`. `docs/damage-events.md` describes the nested event order of damage resolution.
- Solo/PvE opponents (Chimera, Dragonborn, bots) are in `game/solo/` and their turns in `gamesteps/ChimeraTurn.js` and `DragonbornTurn.js`. A bot takes its turn in the normal `ActionWindow`, where `BotTurnPolicy` (using `BotBrain`'s action weights) chooses to use a card, attack or end the turn. Prompts for a Chimera or Dragonborn go to the human as "CHIMERA CHOICE". A bot answers its own: after the pipeline stops, `game.continue()` calls `answerBotPrompts()`, and the bot's `BotController` answers the prompt through `menuButton`/`cardClicked`, with `BotChoicePolicy` ranking the options. A select prompt opened by a card game action carries that action as `originAction`, so the policy can tell help from harm. The policy also ranks the bot's ability targets (`BotTargetCardStrategy`, called from `AbilityTargetCard`), judging a lasting effect or an alteration by what it does to the target. A printed action can be used with nothing to target, so `BotPlayer` leaves those out of the actions it considers. When no action it wants is affordable, the bot meditates from the top of its deck to turn dice to the sides one needs (`BotMeditation`, driven through the meditate prompt by `BotController`). `BotGameRunner` plays bot-vs-bot games with no lobby or sockets (two `BotPlayer`s, the bot defending with `BotDefenceStrategy`); a stall there is a prompt no bot answered, and the result's `waitingOn` names the steps it was stuck in. A bot's `BotProfile` (`player.botProfile` in the game details; lobby bots get `default`) switches its decision rules on and off: `baseline` keeps the first version's play so changes can be measured against it (random ability targets, no phoenixborn abilities), and `BotCombat` holds the fight estimates that smart defence and attack use.
- Shared enums are in `server/constants.js`: `CardType`, `Location`, `BattlefieldTypes`, `Level`, `Magic`, and others. Use these instead of string literals.

### Cards

- Card data (JSON, keyed by `stub`) is in `data/cards/`. Precon decks are in `data/decks/`. The lobby reads both at startup (`CardDataLoader.js` through `AshesCardService`, `PreconDataLoader.js` through `AshesDeckService`, in `server/services/`) and keeps them in memory; they are not stored in MongoDB, so a deploy is all it takes to change them. `PreconDataLoader.js` lists the precon files with their group number and name; a precon's `_id` is its `precon_id` as a string, so `precon_id` must be unique across the files.
- Release dates (`server/services/ReleaseDates.js`, midnight UTC): a card pack file can have a top-level `"releaseDate": "YYYY-MM-DD"` (`null` means no date yet), and a precon deck can have `releaseDate` and `withdrawDate` (the first day it is hidden again, for seasonal decks). Anything before its release date or from its withdraw date is `restricted`, worked out on each request, so it appears and disappears on the day without a deploy. A `"restricted": true` set by hand still works. `restricted` is only enforced in the client: cards are hidden in the deck editor and card list, precons in the deck lists, unless the user can verify decks.
- Card implementations are in `server/game/cards/<Set>/<PascalName>.js`. `cards/index.js` loads every subfolder recursively and keys each card by its static `id`, which must equal the data `stub` (kebab-case).
- Pattern: `class X extends Card` (`../../Card.js`). Override `setupCardAbilities(ability)` and call `this.play(...)`, `this.action(...)`, `this.reaction(...)`, `this.persistentEffect(...)` and so on. Then set `X.id = 'x-stub'; module.exports = X;`. Find an existing card with a similar ability and copy its pattern.
- `docs/implementing-cards.md` and `docs/card_tutorial.md` are left over from Ringteki/Keyteki (DrawCard, provinces, keys). Use them only for general concepts. Real cards in `server/game/cards/` are the reference.

### Tests

- Integration-style card tests are in `test/server/cards/<Name>.spec.js`. Engine and rules tests are in `test/server/*.spec.js` and subfolders (`chimera/`, `dragonborn/`, `dice/`, `bot/`).
- `this.setupTest({ player1: { phoenixborn, inPlay, hand, deck, spellboard, dicepool, ... }, player2: {...} })` builds a game from card stubs. Each named card becomes a camelCase property (`this.moltenGold`), and `this.player1` / `this.player2` are interaction wrappers (`test/helpers/playerinteractionwrapper.js`): `clickPrompt`, `clickCard`, `clickDie`, `clickDone`, `play`, `endTurn`, and others. Custom matchers (`toHavePrompt`, `toHaveDefaultPrompt`, `toBeAbleToSelectDie`, ...) are defined in `test/helpers/integrationhelper.js`.
- Client tests are in `test/client/`. Jasmine runs them in Node as CommonJS, so client code under test must be a dependency-free `.mjs` module (e.g. `client/redux/middleware/apiRequest.mjs`) that the spec loads with `await import(...)` in `beforeAll`. `.js`/`.jsx` client files can't be loaded there.
- Game engine and card changes must include tests (a project rule).

## Conventions

- CommonJS (`require`/`module.exports`) on the server and in tests. ESM/JSX in the client.
- Prettier: 4-space indent, 100-column lines, single quotes (JSX too), no trailing commas. ESLint extends eslint:recommended, react, react-hooks, prettier and jasmine, with `react/prop-types` turned off and `no-unused-vars` ignoring function parameters. `.git-blame-ignore-revs` lists bulk formatting commits for `git blame` to skip (GitHub uses it automatically; locally run `git config blame.ignoreRevsFile .git-blame-ignore-revs`).
- One card per file, with the file named after the card in PascalCase.
- `.github/copilot-instructions.md` is out of date: it mentions Webpack and `server/server.js`, but the build is now Vite and the Express setup is in `lobbyserver.js`.
