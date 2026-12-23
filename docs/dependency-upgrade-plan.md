# Dependency upgrade plan

Outdated and deprecated dependencies still in `package.json`, with what replaces each one. Written December 2026, after unused packages and the SendGrid code were removed (commit `8300be818`).

Each phase is a separate piece of work. After each one, run `npm test`, `npm run lint` and `npm run build`.

## Phase 1: quick swaps (low risk)

### `request` → built-in `fetch` (done)
- `request` has been deprecated since 2020. `server/util.js`, `server/services/PatreonService.js` and `server/scripts/getAvatars.js` now use Node's built-in `fetch` (`6ca449698`).
- `test/server/httpRequest.spec.js` covers `httpRequest`. The Patreon link/unlink flow still has no automated tests, so check it by hand.

### `pmx` → removed
- Abandoned. It was the old PM2 add-on, used for one debug action in `server/gamenode/index.js`.
- The game nodes on Render don't run under PM2, so the action could never be triggered. Removed, and the admin "restart node" command (which ran `pm2 restart`) now exits the process so Render restarts it.

### `uuid` → `crypto.randomUUID()` (done)
- Was used in `server/game/GameObject.js`, `server/game/gamesteps/uiprompt.js`, `server/pendinggame.js` and `server/services/AshesUserService.js`. `uuid.v1()` is now `crypto.randomUUID()`, which is built into Node.
- The dice history (`Player.rerollAllDice`) sorted dice by uuid. That only worked because v1 uuids are time-based, so it put the dice in the order they were made. Dice now carry an `order` number set when they are made, and the history sorts by that.

### `body-parser` → `express.json()` / `express.urlencoded()` (done)
- Was imported at runtime by `server/lobbyserver.js`, but listed under `devDependencies`, so a production install without dev dependencies would have broken.
- Replaced with Express's built-in parsers, keeping the `limit: '5mb'` on the JSON parser.

### `core-js` + `regenerator-runtime` → removed
- Were browser polyfills imported in `client/index.jsx`. Vite already outputs modern JS.
- `client/redux/reducers/cards.js` called `decks.groupBy(...)`, which only existed because of the `core-js/features/array/group-by` polyfill. It now groups with `reduce`. `Object.groupBy` was not used because it needs Safari 17.4, which is newer than Vite 8's default browser target.

## Phase 2: client libraries (medium effort)

### jQuery and its add-ons → `fetch` and formik/yup (done)
Packages removed: `jquery`, `jquery-migrate`, `jquery-validation`, `jquery-validation-unobtrusive`. The client JS bundle went from about 1641 KiB to 1513 KiB.

- `client/redux/middleware/api-middleware.js` now calls `apiRequest` (`client/redux/middleware/apiRequest.mjs`), a `fetch` wrapper that behaves like the old `$.ajax` calls: query strings from GET data, `cache: false`, JSON or text responses, errors carrying `status`. It also sends `X-Requested-With`, because the lobby's error handler checks `req.xhr`. The 401 → refresh token → retry flow is unchanged, except that a refresh request that gets no response now fails the original request instead of throwing.
- The global `$(document).ajaxError` 403 → `/unauth` redirect is now `setForbiddenHandler`, set in `Application.jsx`.
- `client/Components/Form/Form.jsx` (Register, ResetPassword, BanlistAdmin) uses formik. Its yup schema is built from the `validation` rules in `formFields.json` by `formSchema.mjs`. The unused `login`, `forgotpassword` and `profile` field lists were removed.
- `$.isNumeric` in `DeckEditor.jsx` is now `/^\d/.test(line)`. The chat scrolling in `GameChat.jsx`/`PendingGame.jsx` and the panel width in `MovablePanel.jsx` use the DOM directly. The `jquery-migrate` import in `Card.jsx` was removed.
- Tests: `test/client/apiRequest.spec.js` and `test/client/formSchema.spec.js`.

### `moment` → `dayjs` (done)
- Every use in `client/` and `server/` now uses `dayjs`. Files that need durations, UTC or week numbers load the `duration`, `utc` or `weekOfYear` plugin themselves.
- moment's `yy` format token printed the full year, so dates showed as `05-Mar-2026`. dayjs has no `yy`, so those formats are now `YYYY`, and the output is unchanged.
- The admin user pages showed the month where the minutes should be (`HH:MM`). That is fixed to `HH:mm`.
- `moment` is still installed, because `winston-daily-rotate-file` depends on it, but the project no longer uses it directly.
- Tests: `test/server/dates.spec.js` (time limit, disconnection timeout, game log timestamps, game start message).

### `@fortawesome/fontawesome-svg-core` 1.x → 6.x (done)
- The core package and both icon packs are now 6.7.2, so they match. No code changes were needed: the client only uses the core package through `react-fontawesome`.
- 6.7.2 has no install scripts, so the Font Awesome entries were removed from `allowScripts` in `package.json`.

## Phase 3: infrastructure (higher risk, do one at a time)

### `@sentry/node` 6 → 8+ (done: 11)
- Very old, and doesn't match `@sentry/browser` 8 on the client.
- v8 removed `Sentry.Handlers`, which `server/lobbyserver.js:36-37` uses. Replace it with `Sentry.setupExpressErrorHandler(app)`.
- Also used in `server/gamenode/gameserver.js` and `server/socket.js`.
- In v8, `Sentry.init` must run before other imports for auto-instrumentation to work.
- Done: `@sentry/node` and `@sentry/browser` are both 11.29. In 11, `setupExpressErrorHandler` is deprecated in favour of the Express integration, and that integration needs Sentry loaded before Express (a runtime hook). So instead the lobby's last error middleware (now `handleError` in `lobbyserver.js`) calls `captureException` itself, for errors with no status or a 5xx one, as Sentry's handler did. The old `errorHandler` was registered before any route, so route errors never reached it. With tracing off, the inits can stay where they were: a check showed Sentry 11 still adds each request's details to its errors when Express loads first. `configureScope` (removed after 7) is now `captureException(err, { extra })`. It used to set the extra on the global scope, so one error's details stuck to later ones. The client needed no code changes. Tests: `test/server/lobbyErrors.spec.js`, and `test/server/outages.spec.js` for the socket handlers. Not yet checked against the real Sentry project.

### `redis` 3 → 4+ (done: 6.4)
- v4+ is promise-based and needs an explicit `connect()`. Pub/sub needs a dedicated subscriber connection (`client.duplicate()`).
- Used in `server/gamerouter.js` (lobby side) and `server/gamenode/gamesocket.js` (game node side). **This is the link between the lobby and the game nodes**, so test it by starting both and playing a full game locally.
- Done: `redis` 6.4 (needs Node 20+). `server/redisClient.js` makes each client with `createClient({ url, RESP: 2, socket: { connectTimeout, reconnectStrategy } })` and calls `connect()`; the reconnect strategy never gives up, as `retry_strategy` didn't. RESP2 because 6 defaults to RESP3, which needs Redis 6 or later (production's MongoDB turned out to be 4.2, so its Redis may be old too). With RESP2 the client connects with only `AUTH` (when the URL has a password), `SELECT` and `CLIENT SETINFO` (Redis 7.2+, its errors ignored), and Redis Enterprise's maintenance notices are turned off (`maintNotifications: 'disabled'`), so any Redis version will do; the app itself uses only `SUBSCRIBE`, `PUBLISH`, `GET`, `SET ... EX` and `DEL`. `.connected` is now `.isReady`, and `publish`, `get`, `set` and `del` return promises (`PendingGameStore` sets its expiry with `{ expiration: { type: 'EX', value } }`). The old `subscribe` event, which sent the hellos, is gone. The new `subscribe(client, channels, onMessage, onSubscribed)` calls `onSubscribed` when the subscription is confirmed and on each later `ready`, as the client subscribes again before it is ready after a reconnection. The first connection's `ready` can come before or after the confirmation, so it is skipped (sending both gave a node two hellos at startup). The game node's third client, used only to read the `cards` key for `/addcard` (a key nothing writes), is gone: the publisher reads it, as a subscribed client can't send other commands.
- Checked locally against Docker's Redis: a node's startup hello, a lobby restart (its hello and the node's answer), a Redis restart (both sides log it once, reconnect within a second and say hello again), saving and loading the pending games with their 10 minute expiry, and a game started by two scripted players, handed to the node over Redis, with both getting its state from the node. Not checked against the production Redis on Render.

### `monk` → official `mongodb` driver (v6+)
- `monk` 7.3.4 is the last release, from about 2020, and the project is abandoned. It pins `mongodb` 3.7, which MongoDB doesn't list as compatible with the 7.0/8.0 servers that Atlas runs. It usually works anyway, but it's unsupported.
- No newer monk exists, so this means removing monk and calling the driver directly. Used in every `server/services/Ashes*Service.js`, in `LeagueService.js`, and in about 27 scripts under `server/scripts/`.
- Things monk did for you that have to be done by hand:
  - Turn string ids into ObjectIds (`new ObjectId(id)`).
  - Get arrays from `find`: call `.toArray()`.
  - Rename `update`/`remove` to `updateOne`/`updateMany`/`deleteOne`/`deleteMany`.
  - Rename `findOneAndUpdate` options: `returnOriginal` → `returnDocument`.
- Each service currently calls `monk(mongoUrl)` separately, which gives about 7 connection pools. Replace them with one shared `MongoClient`, for example a small `server/services/db.js`. This matters on Atlas, where each tier caps the number of connections.
- Test it by running the lobby against a copy of the production data. Check login, deck save/load, game history, replays, leagues and the admin pages. Only `test/server` covers the engine, so these paths have no automated tests.

### `eslint` 8 → 9 (done)
- ESLint 8 is no longer maintained.
- v9 requires the flat config (`eslint.config.js`) in place of `.eslintrc.js` and `test/.eslintrc.js`.
- Plugins to check for flat-config support: `react`, `react-hooks`, `prettier`, `jasmine`, and `@babel/eslint-parser`.
- There are already about 420 lint errors, mostly Prettier formatting. It may be easier to run `npm run lint:js:fix` before switching, so the switch itself doesn't hide real problems.
- Done: ESLint 9.39 (not 10: `eslint-plugin-react` 7.37 supports only up to 9) with `eslint.config.js`. `@babel/eslint-parser` was dropped, as ESLint's own parser reads all the code. `eslint-plugin-prettier` 5 needs Prettier 3, so Prettier went from 2.8 to 3; its formatting changes (31 places) are one commit, listed in `.git-blame-ignore-revs`. `eslint-plugin-react-hooks` 7 is configured with only its two classic rules, because its recommended set adds the React Compiler rules. The old config applied `jasmine/recommended` outside `test/`, where it did nothing, and only `no-focused-tests` in `test/`; the new one keeps the latter. Lint results are unchanged apart from the Prettier 3 formatting (the same 7 `exhaustive-deps` warnings).

## Progress

- [x] Remove unused packages and the SendGrid code (`8300be818`)
- [x] Phase 1: `request`, `pmx`, `uuid`, `body-parser`, `core-js`/`regenerator-runtime`
- [x] Phase 2: jQuery, `moment`, Font Awesome core
- [x] Remove `i18next` (the site is English only) and `ts-node`
- [x] monk → `mongodb` 7.10 (not 8.0, which needs Node 22.24+ and came out on 2026-12-21). One shared client per URL in `server/services/db.js`, `toObjectId` where monk cast ids, `collection.stats()` (removed from the driver) replaced in `getAvatars.js`. Checked against a local MongoDB: the services, two read-only scripts, and the lobby's register, login, token refresh and deck save/load/share/delete. Not yet checked against a copy of the production data. Then back to `mongodb` 6.22 (2026-12-23): production's MongoDB is 4.2 (wire version 8), and driver 7 needs 4.4, so the lobby could not connect and nobody could log in. Driver 6 is the last to support 4.2; moving to 7 needs the production MongoDB upgraded to 4.4 or later first.
- [x] ESLint 8 → 9.39 with a flat config, Prettier 2 → 3
- [x] Sentry 6 (server) and 8 (client) → 11.29
- [x] `redis` 3 → 6.4
- [x] Phase 3: Sentry, Redis, ESLint 9
