Jobs to do at some point
- Code ARI Dragonborn deck
- fix banlist delete (admin page; not used in prod): the server has no `DELETE /api/banlist/:id` route, and the reducer filters on `entry.id` where Mongo entries have `_id`. Also `res.status(403)` with no `.send()` in `server/api/banlist.js` (and `user.js`) leaves the request hanging
- look at the 11 `react-hooks/exhaustive-deps` lint warnings one by one, trying each screen in the browser (following the linter's advice blindly can change when effects run or cause render loops):
  - `client/Application.jsx` (`background` assigned inside useEffect)
  - `client/Components/Decks/DeckEditor.jsx` (missing `deck`)
  - `client/Components/GameBoard/CardPile.jsx`, `CardPileLink.jsx` (unnecessary `source`)
  - `client/Components/GameBoard/GameChat.jsx` (missing `onPlayerTyping`, `sendMessage`)
  - `client/Components/GameBoard/ReplayControls.jsx` (`doForwardStep` should be a useCallback)
  - `client/Components/GameBoard/SquishableCardPanel.jsx` (unnecessary `maxCards`)
  - `client/Components/Games/GameLobby.jsx` (missing `navigate`)
  - `client/pages/ChimeraPage.jsx` (missing `tab`)
  - `client/pages/EloLadder.jsx` (missing `dispatch`)
- rate-limit what a game socket can send. Nothing limits it now: in `server/gamenode/gameserver.js`, every `game` message (`onGameMessage`) runs a game method and then `sendGameState` rebuilds the state (~50 KB per player) for everyone in the game, and every `requestgamestate` (`onRequestGameState`) resets the socket's `stateDiffer` and sends the full state. A game node is one Node process shared by many games, so a client stuck in a loop (re-sending on each render, a reconnect loop, a delta bug asking for the full state over and over) slows every game on that node. Worth doing before a new front end goes live (see the next item), and it protects against today's clients too. Plan: a per-socket token bucket set up in `onConnection` (e.g. 20 `game` messages a second with a burst of 40; `requestgamestate` at most once a second), messages over the limit dropped and logged once a minute per user (not per message); `playerTyping` limited too. Check the bot and the Unity app send nothing at higher rates (bots answer in-process, not over sockets). Tests: a spec in `test/server/gamenode/` (beside the existing ones there) that sends a burst over the limit and checks the game method ran only up to the limit
- before a new game board (the mobile one being designed, see `docs/client-game-state/README.md`) goes to production, wrap it so its bugs only reach people who chose it:
  - opt-in: a user setting (next to `cardSize` in the account settings) or a URL flag picks the new board; the current `GameBoard` stays the default. The board is chosen in `client/AppRoutes.jsx` (`currentGame?.started ? <GameBoard /> ...`, two routes)
  - load it with `React.lazy` (and `Suspense`), so its code is a separate Vite chunk: an error at import time or a large bundle then only affects its users, not the whole site
  - an error boundary around it that falls back to the current `GameBoard` (copy `client/Components/Site/ErrorBoundary.jsx`)
  - its first PRs client-only, in its own folder; review harder anything touching shared code (`client/redux/actions/socket.js`, `game.js`, reducers) or `server/`, and never change the game state's shape: the Unity app reads the full `gamestate`
- remove the full (non-compact) game board layout. Since 2026-12-20 everyone gets the compact layout: `compactLayout` is always `true` in `client/Components/GameBoard/GameBoard.jsx` and the "Use compact layout" switches are gone, but the full layout's code was kept so it's easy to bring back. Once it's clear nobody wants it back, delete what only runs with `compactLayout` false: the `!compactLayout` branches in `GameBoard.jsx` (the opponent's hand row, `showDeckPile`, `showArchives`), the `compactLayout` prop through `PlayerStats.jsx`, the `full` widths and the `compact` parameter in `client/cardSizes.mjs` (and their cases in `test/client/`), the `compactLayout` defaults in `server/settings.js` and `client/Components/Profile/Profile.jsx`, `server/scripts/temp/changeNewUserLayout.js`, and the `compactLayout` field in `server/scripts/user/layoutPreference.js`

big changes
- maybe rework the front end to drop bootstrap and use an alternative (check keyteki)
- the prompt is fixed width and problematic for mobile
- merge cardlog and chat?
