# Published decks: design

Lets players publish decks, see which ones are popular, play them without copying them, and like
them. It builds on deck sharing (`SharedDeckService`, collection `sharedDecks`), where a share is a
snapshot of a deck's list that later edits don't change.

| Step | What                                                | Status   |
| ---- | --------------------------------------------------- | -------- |
| 1    | Record where a copied deck came from (`copiedFrom`) | Built    |
| 2    | Publishing, withdrawing and a public decks page     | Built    |
| 3    | Playing a published deck from the deck picker       | Built    |
| 4    | Likes, with a "Liked" section in the deck picker    | Proposed |

Names used in step 4 are suggestions.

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

**Opt-in.** The share dialog's Publish button lists a snapshot at `/decks/published`, which needs no
login. A shared link that isn't published stays known only to those who have it. A published deck
must be complete (one Phoenixborn, 30 cards, 10 dice; the server doesn't check the other deck
rules), have no restricted cards and not be a chimera deck.

Fields on the snapshot (`sharedDecks`):

- `published`: when it was published. The deck's last published snapshot is the one listed.
- `withdrawn`: when it was withdrawn.
- `anonymous`: the owner's name isn't shown. `username` stays, to know whose it is.
- `copiedFrom`: the deck's own record when it was published, for "based on a deck by X". Following
  the `shareId`s leads back to the original, as long as those snapshots exist.

**One entry per deck.** Resharing an edited deck makes a new snapshot, so copies are counted by the
original `deckId`. An older version's page links to the listed one.

**The page** filters by name and Phoenixborn and sorts by popular, most copied or newest. A deck is
left out while it has restricted cards.

| Route                                      | For                                                |
| ------------------------------------------ | -------------------------------------------------- |
| `GET /api/published-decks`                 | Anyone: `name`, `pb`, `sort`, `page`, `pageSize`   |
| `PUT /api/shared-decks/:shareId/published` | The owner: publish, or publish again               |
| `DELETE /api/shared-decks/:shareId`        | The owner: stop sharing or withdraw                |
| `DELETE /api/shared-decks/:shareId/owner`  | The owner: take their name off a withdrawn deck    |
| `DELETE /api/published-decks/:shareId`     | Moderators (`canManageUsers`): remove for everyone |

### Popularity

| Signal | Shows                    | Weakness                          |
| ------ | ------------------------ | --------------------------------- |
| Copies | Someone wanted to try it | Not whether they liked it         |
| Plays  | People use it            | Copies may have been edited since |
| Likes  | An endorsement           | Likely to be few                  |

- A player uses a deck by copying or playing any published version of it. "Popular now" ranks by the
  players who did in the last 60 days and "Most used" by all of them. Equal decks are newest first.
- Each player counts once per deck, and the owner and the computer's players never do.
- Copies are counted from the decks that exist, so a player who deletes their copy stops counting,
  unless they also played the deck. Games played with a copy don't count again: copies get edited.
- Show likes separately (step 4).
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
- Step 4 should make liking a deck count as using it.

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
- Not built: a "Play this deck" button on the published deck's page. A withdrawn deck isn't in the
  picker either, so its players need to copy it to go on using it, except in a rematch. Step 4's
  "Liked" section is the place for those.

## 4. Likes

- One like per user per deck, login required, not on your own decks. It can be taken back.
- Liked decks get their own section in the deck picker, so a like also works as a bookmark. That
  gives players a reason to like decks, and no need to copy one just to keep it.
- A like records the snapshot liked as well as the deck, so the player keeps that version.
