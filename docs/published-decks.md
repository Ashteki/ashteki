# Published decks: design

Lets players publish decks, see which ones are popular, play them without copying them, and like
them. It builds on deck sharing (`SharedDeckService`, collection `sharedDecks`), where a share is a
snapshot of a deck's list and description (stored as `notes`) that later edits don't change. Snapshots
made before descriptions were shared have none; sharing or publishing the deck again adds it.

| Step | What                                                | Status |
| ---- | --------------------------------------------------- | ------ |
| 1    | Record where a copied deck came from (`copiedFrom`) | Built  |
| 2    | Publishing, withdrawing and a public decks page     | Built  |
| 3    | Playing a published deck from the deck picker       | Built  |
| 4    | Likes, with a "Liked" section in the deck picker    | Built  |

## 1. Where a copy came from

"Copy to my decks" on a shared deck sends its `shareId` with the new deck. The server looks up the
snapshot and stores on the copy:

```js
copiedFrom: {
    (shareId, deckId, username);
} // the snapshot, the deck it was made from, its owner
```

- The server ignores a `copiedFrom` sent by the client.
- Editing the copy doesn't change the record. It holds the deck and username itself, so it outlives
  the snapshot.
- If the snapshot was deleted while the viewer had it open, the copy is saved without a record.
- The original's `deckId` is stored but not sent to clients, because a deck id is enough to play the
  deck (see step 3).
- Copies made before this was built have no record. Duplicating your own copy doesn't carry the
  record over.
- The server doesn't check that the saved list matches the snapshot, so a user could fake one copy
  of a deck. Counting distinct users limits what that is worth.

## 2. Publishing

**Opt-in.** The share dialog's Publish button takes a snapshot of the deck as it is and publishes it
in one click; the snapshots listed below it have their own. A published deck is listed at
`/decks/published`, the Published section of the decks page, which needs no login. A shared link that
isn't published stays known only to those who have it. A published deck must be complete (one
Phoenixborn, 30 cards, 10 dice; the server doesn't check the other deck rules), have no restricted
cards and not be a chimera deck.

Fields on the snapshot (`sharedDecks`):

- `published`: when it was published. The deck's last published snapshot is the one listed.
- `withdrawn`: when it was withdrawn.
- `pinnedUntil`: a deck manager pinned it to the home screen until then (below).
- `anonymous`: the owner's name isn't shown. `username` stays, to know whose it is.
- `copiedFrom`: the deck's own record when it was published, for "based on a deck by X". Following
  the `shareId`s leads back to the original, as long as those snapshots exist.

**One entry per deck.** Resharing an edited deck makes a new snapshot, so copies are counted by the
original `deckId`. An older version's page links to the listed one.

**The page** filters by name and Phoenixborn and sorts by popular, most used, most liked or newest. A deck is
left out while it has restricted cards. Decks are shown with their cards, as the precons are
(`DeckListEx.jsx`, through `PublishedDeckEntries.jsx`), and a logged-in player can play, like or clone
one from the list; cloning records `copiedFrom` as copying it from its page does. A deck's
description opens with a button in the list and is under the cards on its page, and a copy keeps it. The deck picker has compact rows.

| Route                                      | For                                              |
| ------------------------------------------ | ------------------------------------------------ |
| `GET /api/published-decks`                 | Anyone: `name`, `pb`, `sort`, `page`, `pageSize` |
| `GET /api/trending-deck`                   | Anyone: the deck for the home screen             |
| `PUT /api/published-decks/:shareId/pin`    | Deck managers (`canVerifyDecks`): pin for a week |
| `DELETE /api/published-decks/:shareId/pin` | Deck managers: unpin early                       |
| `PUT /api/shared-decks/:shareId/published` | The owner: publish, or publish again             |
| `DELETE /api/shared-decks/:shareId`        | The owner: stop sharing or withdraw              |
| `DELETE /api/shared-decks/:shareId/owner`  | The owner: take their name off a withdrawn deck  |
| `DELETE /api/published-decks/:shareId`     | Deck managers: remove for everyone               |

The home screen shows the first of "Popular now" as "Trending now" (`TrendingDeck.jsx`), or the newest
deck, headed "Newly published deck", when no deck has been used in that time. Under it are the deck's
games and copies in those 60 days and all its likes, leaving out zeros.

A deck manager can put another deck there, headed "Deck of the week", with "Pin to home page" on the
published deck's page (`SharedDeck.jsx`). It stays for a week, or until it is unpinned; then the most
popular deck is back.

- One deck is pinned at a time: pinning another replaces it, and pinning doesn't change the order of
  the published list.
- The pin is on the snapshot, so the home screen keeps showing the version the deck manager chose if the
  owner publishes a newer one.
- Withdrawing the deck ends the pin, and publishing it again doesn't bring it back. While a pinned
  deck has restricted cards, the most popular one is shown.

### Popularity

| Signal | Shows                    | Weakness                          |
| ------ | ------------------------ | --------------------------------- |
| Copies | Someone wanted to try it | Not whether they liked it         |
| Plays  | People use it            | Copies may have been edited since |
| Likes  | An endorsement           | Likely to be few                  |

- A player uses a deck by copying or playing any published version of it. "Popular now" ranks by the
  players who did in the last 60 days and "Most used" by all of them. Equal decks are newest first.
- Each player counts once per deck, and the owner and the computer's players never do.
- The list also gives each deck's `copies` (players who copied it) and `games` (games played with it,
  one that two players used it in counting once), over the same time as `players` and without the
  owner's.
- Copies are counted from the decks that exist, so a player who deletes their copy stops counting,
  unless they also played the deck. Games played with a copy don't count again: copies get edited.
- Likes are shown separately, with an order of their own ("Most liked"): they don't affect the others.
- Don't show win rates: samples are small and depend on who is playing.

### Withdrawing

A popular deck shouldn't vanish because its owner tidied up, or players would keep copies just in
case. What the owner's delete does depends on the snapshot:

| Snapshot                           | Result                                   |
| ---------------------------------- | ---------------------------------------- |
| Never published                    | Deleted                                  |
| Published, not used by anyone else | Deleted                                  |
| Published and used by others       | Withdrawn: kept, with a `withdrawn` date |

- A withdrawn deck isn't listed and can't be seen or played, except by its owner and the players who
  use it. Publishing it again restores it with its players.
- Withdrawing the listed version does the same to the deck's older published versions, or one of
  those would be listed in its place. Withdrawing an older version leaves the listed one alone.
- The owner can take their name off a withdrawn deck. That also takes it off the `copiedFrom` of its
  copies and of decks based on it, and publishing the deck again doesn't put it back on those.
- An owner who has deleted the deck itself can still withdraw it, from its published page.
- A moderator's removal deletes every shared version of the deck, copied or not. It doesn't stop the
  owner publishing the deck again, or change players' own copies.

## 3. Playing without copying

- The deck picker (`SelectDeckModal.jsx`) has a "Published" tab beside My Decks, for constructed and
  solo games, with the same list as the public page (`PublishedDeckList.jsx`).
- The client sends the snapshot's `shareId` as the deck id in the `selectdeck` message. The lobby
  tells them apart by form (a `shareId` is a UUID, a deck id an ObjectId), and the deck it makes has
  the `shareId` as its `_id`, so a rematch finds it again.
- `PublishedDeckService.getPlayable` decides whether the player may play it: it must be published,
  have no restricted cards and, if withdrawn, be theirs or one they use. A link that was never
  published can't be played without copying it.
- The game node puts the `shareId` on the player in the finished game's record, which is how plays
  are counted. A game that is abandoned doesn't count.
- After the game, a player who used a published deck gets a "Copy Deck" button on the game over
  screen (`WinLoseSplash.jsx`).
- The lobby only lets players choose stored decks that are their own. Before this step, anyone with
  a private deck's id could play it.
- "Play this deck", in the list and on a published deck's page, takes the player to the lobby and
  keeps the deck (`playDeck` in the lobby state) until they are in a game that hasn't started, one
  they create or join, and then selects it (`client/playDeck.mjs`). A format the deck can't be played
  in, such as precon, refuses it with a message. The precon lists have the button too, and
  `playDeck.mjs` has the formats each precon group can be played in.

## 4. Likes

- One like per player for a deck, login required, not for their own decks. It can be taken back.
- `DeckLikeService` keeps them in the `deckLikes` collection: `{ deckId, shareId, username, liked }`.
  Counts are by `deckId`. The `shareId` is the version the player liked, which is the one they keep;
  liking a newer version moves the like to it.
- Liking a deck counts as using it, so a deck someone likes is withdrawn rather than deleted, and
  they can still see, play and copy it. Taking back the like gives that up, unless they copied or
  played it too.
- A player who can still see a withdrawn deck can like it, to get it into their Liked list.
- Like buttons (`LikeDeckButton.jsx`) are in the list, on the deck's page and on the game over screen.
  The list finds which decks the player likes with one `GET /api/liked-decks`. Liked decks
  are a tab of the Published section and of the deck picker (`LikedDeckList.jsx`), and show when a deck
  was withdrawn or has a newer version. A deck with restricted cards is left out until they are
  released.
- A moderator's removal deletes the deck's likes.

| Route (login required)                                 |                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| `GET`, `PUT`, `DELETE /api/shared-decks/:shareId/like` | The user's like: each responds with `canLike`, `liked` and `likes` |
| `GET /api/liked-decks`                                 | The decks the user likes, latest first                             |
