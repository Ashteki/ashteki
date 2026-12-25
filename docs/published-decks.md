# Published decks: design

Lets players publish decks, see which ones are popular, play them without copying them, and like
them. It builds on deck sharing (`SharedDeckService`, collection `sharedDecks`), where a share is a
snapshot of a deck's list that later edits don't change.

| Step | What                                                | Status   |
| ---- | --------------------------------------------------- | -------- |
| 1    | Record where a copied deck came from (`copiedFrom`) | Built    |
| 2    | Publishing, withdrawing and a public decks page     | Proposed |
| 3    | Playing a published deck from the deck picker       | Proposed |
| 4    | Likes, with a "Liked" section in the deck picker    | Proposed |

Field names below, other than `copiedFrom`, are suggestions.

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

**Opt-in.** The share dialog gets a "List publicly" choice, stored on the snapshot (`published`, a
date). Existing shares stay unlisted: their owners shared a link, not a public deck.

**One entry per deck.** Resharing an edited deck makes a new snapshot, so copies, plays and likes
are grouped by the original `deckId`, and the list shows the deck's latest published snapshot. An
older snapshot stays usable for those who liked it, with a "newer version available" note.

**The page.** Filter by Phoenixborn; sort by popular or newest, so new decks get seen. A deck with
restricted cards isn't listed, as shared decks already behave.

**Copies of copies.** If a copy is published, its immediate source gets the credit for being copied
("based on X's deck"). To keep the original as well, a snapshot should carry its deck's
`copiedFrom` from this step on. Until then the chain can only be followed through decks that still
exist.

### Popularity

| Signal | Shows                    | Weakness                          |
| ------ | ------------------------ | --------------------------------- |
| Copies | Someone wanted to try it | Not whether they liked it         |
| Plays  | People use it            | Copies may have been edited since |
| Likes  | An endorsement           | Likely to be few                  |

- Rank by distinct players who copied or played the deck, and show likes separately.
- Count each user once per deck, and never the owner.
- Rank on recent activity (say the last 60 days), with an all-time option, so early decks don't stay
  on top forever.
- Don't show win rates: samples are small and depend on who is playing.

### Withdrawing

A popular deck shouldn't vanish because its owner tidied up, or players would keep copies just in
case. What the owner's delete does depends on the snapshot:

| Snapshot                                              | Result                                   |
| ----------------------------------------------------- | ---------------------------------------- |
| Never published                                       | Deleted, as now                          |
| Published, not copied, played or liked by anyone else | Deleted                                  |
| Published and used by others                          | Withdrawn: kept, with a `withdrawn` date |

A withdrawn deck leaves the public list, search and rankings, and its link stops working, except for
players who liked, played or copied it: they can still view, play and copy it. Its counts are kept,
so publishing it again restores them.

- The button on a published deck says "Withdraw", and both it and publishing explain that players
  already using the deck keep access.
- The owner can have their name removed from a withdrawn deck. That has to cover the username in
  its copies' `copiedFrom` too.
- Moderators can remove a deck for everyone, for example for an offensive name.

## 3. Playing without copying

- The deck picker (`SelectDeckModal.jsx`) gets a "Published" tab beside the precons, with search and
  a Phoenixborn filter. A "Play this deck" button on the public page can follow.
- `selectDeck` in `server/lobby.js` gets snapshots as a third source, beside precons and stored
  decks. Rematches select each player's deck again by id, so they need it too.
- The server checks that the player may use the deck (published, or withdrawn and already used by
  them) and that it has no restricted cards.
- The game record's `deckid` identifies the snapshot, so its plays can be counted.
- After the game, offer "Copy to my decks" (and "Like", from step 4).

**Fix with this step:** `selectDeck` loads a stored deck by id without checking that it belongs to
the player, so anyone who has a private deck's id can play it.

## 4. Likes

- One like per user per deck, login required, not on your own decks. It can be taken back.
- Liked decks get their own section in the deck picker, so a like also works as a bookmark. That
  gives players a reason to like decks, and no need to copy one just to keep it.
- A like records the snapshot liked as well as the deck, so the player keeps that version.
