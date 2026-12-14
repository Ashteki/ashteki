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

big changes
- maybe rework the front end to drop bootstrap and use an alternative (check keyteki)
- the prompt is fixed width and problematic for mobile
- merge cardlog and chat?
