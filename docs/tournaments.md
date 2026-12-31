# Tournaments and leagues

Tournaments run on the site: an organiser creates one, players register and submit decks, the organiser pairs each round, and the games played record their own results. The Phoenix League (PHX, also PL) and the First Five League (FFL) use the same records, and have pages with their rounds, games, replays and standings. Nothing recorded for a tournament or league is ever deleted.

`CLAUDE.md` says where the code is. This document has what is left to do, how things work, and why.

## What is left

Tournaments and the leagues' part of the site are built and released (December 2026). In order:

1. **Before the first PHX pairings of 2027, on 4 January:** check that the latest version of the Discord bot (`ashes-carousel-bot`, a separate repo) is deployed, so that the whole season has players' Discord ids.
2. **Turn on joining the Phoenix League on the site:** tell its players that they will have to link their Discord account, then set `DISCORD_PHX_ROLE_ID` on the lobby. Everything else is set up, and FFL is on.
3. **Run a small friendly tournament** with real players and a top cut. Practice tournaments on a local copy worked, but these are untried: a phone, a whole game played to the end, and real Discord.
4. **Be ready for the Collection of Ashes**, in about October 2027.

**Backups** matter as much as the code. The production database is one self-hosted MongoDB. The move to Atlas (`docs/atlas-migration.md`) brings backups: check that their retention is long enough, and until then take a regular `mongodump` of the event collections and their games.

### The bot becomes a front end

The bot is to have no league data of its own. It stays a separate program, as it keeps a connection to Discord open that each deploy of the lobby would drop, and much of it has nothing to do with the leagues.

1. The lobby pairs the leagues, with their own rule (random, avoiding recent opponents), from the members who have the role. `!phx pair`, `latest` and `previous` ask the lobby. Not before the season has started on 4 January.
2. The bot's database, the copying of its rounds and `!link` are then retired, once all its rounds and links have been copied.

The cost is that pairing a league needs the lobby to be up.

### If wanted

- New rounds and results posted to Discord.
- Best of three, round robin, agreed match times, reminders by email.
- Decks hidden from an organiser who is playing.

## Tournaments

A tournament goes from draft (only its organisers see it) to registration, running and finished, or is cancelled. Its page is `/events/<slug>`, and its organisers' page `/events/<slug>/manage`.

**Organisers.** Someone with `canManageTournaments` creates it, and can name others to organise that one without the permission. Their changes go in its log. They can add, drop, remove and restore players at any time, and let a player submit a deck after the deadline.

**Entry.** Open, or by invitation. Players must have linked their Discord account and be in the Ashes server:

- This is checked before they take a place. Someone not linked approves it on Discord and comes back registered; someone not in the server is given the invite link first.
- It is checked again every 15 minutes, and at the start. Before the start, someone who has left loses their place. After it, the organisers are told and decide.
- When Discord doesn't answer, nobody is registered and nobody is removed.

**Decks.** Required, optional or not collected. A submitted deck is a copy, so changing the deck later changes nothing, and it is the one the player's matches use. A tournament that requires decks doesn't start while a player has none.

**What others see.** Each tournament sets when its submitted decks are shown, and its games' decks, chat and replays:

| Setting | Submitted decks | Games |
| --- | --- | --- |
| Closed (the default) | When it finishes | When it finishes |
| By round | When the first round closes | As their round closes |
| Open | When it starts | As each game ends |

Players see their own games once they have ended, and organisers every deck. A cancelled tournament's decks and games stay hidden. People can watch any of its games live.

### Rounds

1. The organiser asks for a Swiss round. The site pairs players with the same record, or as close as can be, without rematches. A bye goes to the weakest player who hasn't had one, or at random in the first round.
2. They swap any players they like, set a deadline and publish. Until then the round is only in their open page, and closing the page loses it.
3. Players press Play, on the tournament's page or under the home screen's League button. The second to press it joins the first one's game, no one else can take a seat, and submitted decks are selected already. The result is recorded as the game ends. A game without a winner leaves the match to be played again.
4. The organiser enters or corrects results: played elsewhere, a forfeit, or no result, which gives neither a win. If a player drops out, their open match waits for the organiser to do this.
5. The organiser closes the round, before or after its deadline, once every match has a result. Then the next can be paired.

After any Swiss round they can start a top cut of 4 or 8: first plays last, and every match needs a winner. A result that a later cut round was paired by can't be changed.

### Standings

Worked out from the results each time, in the order of the organised play rules (`docs/op_rules-version9.pdf`):

1. Wins (a bye or a win by forfeit counts as one)
2. Head to head, when exactly two players are tied
3. Opponents' total wins
4. Blood points earned: 25 for a win, otherwise the wounds on the opponent's Phoenixborn
5. Fewest blood points earned by opponents against the player
6. Most blood points earned by opponents overall
7. By lot, which is always the same for the same player in an event

Those in a top cut come first, by how far they got.

## Leagues

- **Rounds** are weekly and paired by the Discord bot, from whoever has the league's role. The lobby copies them from the bot's database every two minutes. A match can be played while its round is one of the league's last two.
- **PHX** has an event for each calendar year, made by the year's first round. Pairing stops some time in October, with no formal end. Its standings are in order of wins.
- **FFL** is one event that never ends. Its page shows a period, this month at first, and its standings are in order of games played, as it rewards joining in.
- **Every game with the league's label and a winner counts**, paired or not. Those from before 2024 have no round, as pairings had no id then. An organiser can link a game that wasn't started with Play to its match on the league's page, if the same two players started it within two weeks of being paired.
- **Decks** aren't collected: a game's decks are recorded as it starts.
- **The Collection of Ashes** is an invite-only tournament made from the year's PHX event: the organiser ticks players in its standings.
- **Who a player is** comes from their linked Discord account where the pairing has Discord ids, or else from the bot's `!link`, an organiser (the Names tab of the league's page) or the games they played.

### Joining and leaving

Being in a league is having its Discord role, so the site keeps no list and its buttons do the same as the bot's commands. Joining on the site needs a linked Discord account and membership of the server; the bot's commands don't need the link, only remind people of it. Someone who has a match to play chooses:

- **Leave after this match**: they aren't paired again, and the match stays open. `!phx drop` does this.
- **Leave now**: the match is closed, shown as "Dropped", and the opponent told in the league's channel. It doesn't change the standings. It is refused while they are in a game for the match.

Players who already have the role keep it. Play asks those not linked to approve it on Discord, then goes on to their match.

## Decisions

- **Leagues and tournaments share one model, the *event*.** They differ in how players join and are paired.
- **`canManageTournaments` also lets its holder give players alt arts.** That is intended: organisers are trusted.
- **Organisers may play, and still see every deck.** The tournament's page says that they are playing.
- **A replay shows both hands and decks**, so it follows the same setting as the decks.
- **A match is one game.**
- **Tournament players must be in the Ashes Discord**, so that places only go to people the organiser can reach.
- **Players join the server themselves.** Adding them would need more permissions, from them and for the bot.

## Data

Three collections in the site's main database, through `EventService`:

- **`events`**: a league's season or a tournament, with its settings, organisers, rounds, top cut and log.
- **`eventPlayers`**: one for each player in an event, with the user's id as well as the name, their status and their submitted deck.
- **`eventMatches`**: one for each pairing, byes included, with its result. Its `pairingId` is its game's `pairing.id`.

How the records are kept:

- No code deletes them. A tournament is cancelled, a player dropped or removed, and a result corrected, with the one before in the log.
- `deleteOldReplays.js` and `deleteGame.js` leave league and tournament games alone, and `renameuser.js` updates the event records too.
- Someone who asks for their account to be erased has the name replaced in the records, and the results stay.
- If the lobby or database is down as a game ends, the lobby finds its result later: it looks every two minutes.
- Discord ids of league players are never sent to clients.
