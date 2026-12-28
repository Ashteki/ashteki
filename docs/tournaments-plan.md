# Tournaments and leagues: plan

Tournaments run on the site: an organiser creates one, players register and submit decks, the organiser pairs each round, and the games played record their own results. The PHX and FFL leagues get pages listing their rounds, games and replays, and use the same records. Nothing recorded for a tournament or league is ever deleted.

Stages 1 to 5 are built; stage 6 isn't. The decisions below were settled on 27 December 2026, and T12 to T17 (Discord membership, stage 4b, and the bot) on 28 December.

The Phoenix League is also called PL, and its code is PHX. FFL is the First Five League.

## What there is now

- **Leagues are paired by the Discord bot** (`ashes-carousel-bot`). `!phx pair` and `!ffl pair` pair everyone with the league's Discord role, avoiding rematches from the last 10 rounds, and save the round to the bot's own database (`pairings`). `!link` ties a Discord display name to an Ashteki username (`namelinks`). The lobby only reads that database (`LeagueService`).
- **The home screen's League button** lists a player's last two rounds, and Play makes the game with the league's settings (PHX is ranked, with a 30 minute chess clock).
- **A finished league game** has `label` (`PHX` or `FFL`) and `pairing` (the bot's pairing, with its `id`). Tournament managers can list them on the Tagged Games page.
- **`canManageTournaments`** exists ("Tournaments Manager").

In the local copy of the bot's database there are 179 PHX rounds and 203 FFL rounds since January 2023. In the last year that is 92 rounds, 643 pairings and about 30 to 40 names in each league. Pairings have had an `id` only since January 2024, so earlier games can't be matched to their pairing with certainty.

### Problems to fix on the way

| Problem | Effect |
| --- | --- |
| `server/scripts/game/deleteOldReplays.js` deletes every replay older than 3 months, league games included | Replays already deleted can't be recovered. The next run deletes more, and `convertOldReplays.js` says to run it first |
| A game's record has each deck's id and name, not its list | If the deck is edited or deleted, what was played is lost |
| The client sends the pairing and settings, and the server doesn't check them | Anyone can make a game that counts as someone else's league game |
| Each press of Play makes a new game | If both players press it, they sit in two games |
| A pairing counts as played once a game has `finishedAt`, with or without a winner | A game ended by agreement, by a rematch or by a failed connection uses up the pairing |
| Players are known by Discord display name, which they can change | Only 37 of about 110 names ever in PHX, and 50 of about 120 in FFL, have a link to an Ashteki user |
| `renameuser.js` changes the name on games and decks; `deleteGame.js` deletes any game | Both would damage tournament records |

## Decisions

| # | Decision | Decided |
| --- | --- | --- |
| **T1** | One model for leagues and tournaments, or two | **One**, called an *event*, of kind `league` or `tournament`. Rounds, matches, results, decks and pages are the same. They differ in how players join and are paired |
| **T2** | Who can organise | People with `canManageTournaments` create events, and can name co-organisers for one event who don't need the permission. That permission also lets its holder give players alt arts, which is intended: every tournament organiser (TO) is trusted |
| **T3** | Pairing | **Swiss**, by the organised play rules (`docs/op_rules-version9.pdf`): random first round, then by record, no repeat opponents, a bye to the weakest player who hasn't had one. The organiser can change any pairing before publishing the round. Then an optional top cut of 4 or 8 |
| **T4** | What "schedule games" means | **A deadline for each round**, not a time for each match. The deadline is a guide: matches can still be played after it, until the organiser closes the round, which they can also do early. League rounds are weekly |
| **T5** | Decks | Each event sets decks as **required**, **optional** or **not collected**, with a deadline (the start, unless set otherwise). At the deadline they lock, and matches are played with the submitted copy. Leagues don't collect decks: the deck is recorded as each game starts |
| **T6** | When others see decks and replays | Each event sets **after the event** (the default for tournaments), **after each round**, or **straight away** (leagues). A replay shows both hands and decks, so it follows the same setting |
| **T7** | An organiser who also plays | Allowed, and they see every deck as other organisers do. The event page says that they organise it. Hiding decks from them can be added later if needed |
| **T8** | Games in a match | **One**, as in the organised play rules. A match holds a list of games, so best of three can be added later |
| **T9** | League seasons | **PHX has an event for each calendar year.** The first pairings of 2027 are on 4 January. Pairing stops some time in October, with no formal end date. **FFL is one event that never ends** |
| **T10** | Who pairs the leagues | **The bot, for now.** The site copies its rounds. Moving pairing to the site is stage 6 |
| **T11** | How players get into an event | **Open** (they register themselves) or **invite only** (the organiser invites them and they accept). Invite only is for the Collection of Ashes, the tournament for the year's best PHX players that follows the league in October |
| **T12** | Who can register for a tournament | **Only members of the Ashes Discord server**, checked before they take a slot. Otherwise slots go to people the organiser can't contact |
| **T13** | How someone who isn't a member gets in | **They join it themselves**, by an invite link, then register again. Adding them automatically would save a step, but the bot would need Create Invite and Discord would ask each player to let the site join servers for them |
| **T14** | Who is in a league | **Whoever has its Discord role**, `phoenix-league` or `first-five-league`, as now. The site's Join and Leave change the role, so there is no second list |
| **T15** | Leaving a league with a match to play | **The player chooses**: "Leave after this match" or "Leave now" |
| **T16** | Whether league players must link their Discord account | **Yes**, as tournament players must |
| **T17** | Whether the Discord bot stays separate | **A separate program, but without league data of its own**: the lobby comes to own the players, rounds, pairing and links, and the bot asks it. In steps, below |

## Data

Three collections in the site's main database, through `EventService`. Stage 3 made them for the leagues, with only the fields those need (its class comment lists them); the rest below is for tournaments. A stored player always has the user's id as well as the name, so renaming a user doesn't break the record.

```js
// events
{
    _id, slug: 'phx-2027', kind: 'tournament' | 'league', name, description,
    status: 'draft' | 'registration' | 'running' | 'finished' | 'cancelled',
    organisers: [{ userId, username }],
    entry: 'open' | 'invite',
    league, // on a Collection of Ashes: the PHX event its players come from
    registrationCloses, deckDeadline, startsAt,
    maxPlayers,
    decks: 'required' | 'optional' | 'none',
    reveal: 'closed' | 'round' | 'open',
    game: { gameFormat, ranked, clockType, gameTimeLimit, allowSpectators, showHand },
    rounds: [{ id, pairedAt, stage: 'swiss' | 'cut', deadline, closedAt }], // numbered in order when shown
    cut: { size, seeds }, // the players' ids, the best first, once the top cut is paired
    log: [{ at, by, action, detail }] // what organisers changed
}

// eventPlayers: one for each player in an event
{
    _id, eventId, key, userId, username, discordName, linkedBy: 'link' | 'game', // key: unique in the event
    status: 'invited' | 'registered' | 'dropped' | 'removed',
    droppedAfterRound, seed, noClock,
    deck: { submitted, ...the list, as SharedDeckService.listOf gives it }
}

// eventMatches: one for each pairing, byes included
{
    _id, eventId, roundId, pairedAt, table, bye,
    pairingId, // the bot's id for a league pairing; every match has one
    players: [{ playerId }], // one player for a bye
    result: { type: 'played' | 'bye' | 'forfeit' | 'noresult', winner, bloodPoints, gameId, by, at }
}
```

- **A game belongs to the match** whose `pairingId` is its `pairing.id`, for leagues and tournaments alike. A pending game, a saved one and a game's record all have `pairing` already.
- **Decks are kept on the game's record** (`decks`, from stage 1), which is never deleted either, so the match doesn't copy them. They don't depend on the player's deck or a shared deck, both of which their owner can delete.
- **Status changes** are made only by `EventService`, which refuses those that make no sense, such as registering for a running tournament.
- **Indexes:** `slug`, `eventId` with `key`, and `pairingId` are unique, which is what lets a round be added again safely; `eventId` and `roundId` on `eventMatches`.

## Keeping the records

- `EventService` has no delete. An event is cancelled, a player is dropped or removed, and a wrong result is replaced, with the old one kept in the event's log.
- `deleteOldReplays.js` skips games with a `pairing`, or a `PHX` or `FFL` label. `deleteGame.js` refuses them.
- `renameuser.js` also updates the three collections.
- Someone who asks for their account to be erased has the name replaced in event records, and the results stay.
- **Backups matter as much as the code.** The production database is one self-hosted MongoDB. The move to Atlas (`docs/atlas-migration.md`) brings backups; check that its retention is long enough, and until then take a regular `mongodump` of the event collections and their games.
- Space isn't a concern: at about 30 KB a replay, the leagues' 640 pairings a year come to about 20 MB.

## How a match is played

1. The player presses Play on the match, on the home screen or the event page. The client sends only `playmatch` with the match's id.
2. The lobby checks that the user is in the match, that its round is published and that it has no result. If the opponent already has a game waiting for this match, the player joins it. Otherwise the lobby makes the game, with the event's settings and a replay always kept.
3. Only the match's two players can take the seats. A submitted deck is selected by the lobby and can't be changed. Players still choose their first five in the game as usual.
4. On starting, both decks go on the game's record.
5. When the game ends (`GAMEWIN`), the lobby records the winner and blood points. A game without a winner leaves the match open to play again, or for the organiser to decide.
6. The organiser can enter or correct any result: a forfeit, a game played elsewhere, or a disconnection.

A result can be missed if the lobby or database is down at that moment, so the lobby also looks for finished games of matches without a result, every two minutes. A rematch doesn't carry the match over, so it is an ordinary game, as it is for leagues now.

### Closing a round

The organiser closes a tournament round when they choose, before or after its deadline. If matches have no result, the page lists them and asks for one for each: a forfeit by either player, or no result, which gives neither a win. Then the round is closed and the next can be paired. Its matches can no longer be started; a game already under way when the round closes is attached to its match but doesn't change the result, and the organiser can correct it.

League rounds aren't closed. A league match without a result can be played while its round is one of the league's last two, as now.

## Leagues

- **A PHX round belongs to the year it was paired in.** The first round of a new year makes that year's event, so standings start again without anyone doing anything. Last year's event is then marked finished. Nothing happens in October.
- **FFL standings** cover a period, as three years of results in one table say little: this calendar month (the default), the last one, the last 3 months, the last 12 months or everything.
- **The Collection of Ashes** is a tournament made from the year's PHX event. Its organiser opens the standings, ticks the players to invite, and they accept on the event page. The two events link to each other.
- `getTagReport` in `AshesGameService.js` splits PHX seasons at 23 November 2023. The new pages use calendar years instead, so games from the end of 2023 count towards 2023.

## The Discord bot

The bot stays its own program. It keeps a connection to Discord open, which would drop at each deploy of the lobby; a crash of one leaves the other running; and much of it (card lookups, carousel decks, `!lfg`) has nothing to do with the leagues.

It shouldn't keep league data, though. Today it writes rounds to its own database and the lobby copies them, pairing is in one program and results in the other, and the two are matched by display name. So it becomes a front end: `!phx pair` asks the lobby to pair and posts the answer.

1. **Stage 4b:** the bot saves Discord ids, and first calls the lobby, to ask whether someone is linked.
2. **After stage 5**, when the site pairs tournaments: the lobby pairs the leagues too, with their own rule (random, avoiding recent opponents), from the members who have the role. `!phx pair`, `latest` and `previous` call it. Not before the season starts on 4 January 2027.
3. **Then** the bot's database, `LeagueSync`'s copying and `!link` are retired, once its rounds and links have all been copied. `LeagueSync` still looks for missed results.

The cost is that pairing a league needs the lobby to be up. If it isn't, the bot says so, and the pairing is done later.

## Standings

In a pure module, `server/events/standings.js`, worked out from the results each time rather than stored. The order is the one in the organised play rules:

1. Wins (a bye counts as one)
2. Head to head, when exactly two players are tied
3. Opponents' total wins
4. Blood points earned: 25 for a win, otherwise the wounds on the opponent's Phoenixborn
5. Fewest blood points earned by opponents against the player
6. Most blood points earned by opponents overall
7. Random, drawn once and saved, or the organiser's choice

The game record already has each Phoenixborn's wounds. Leagues show wins, games played and win rate, as the Tagged Games page does.

## Pages

| Page | Who | What |
| --- | --- | --- |
| `/events` | Everyone | Tournaments open for registration, running and finished; the two leagues |
| `/events/<slug>` | Everyone | Tabs for details, players, rounds and standings. Each played match has its result, Phoenixborn, decks, replay and game report, once revealed |
| `/leagues/phx`, `/leagues/ffl` | Everyone | The league's page. PHX opens on the current year and lists the past ones; FFL has a choice of period |
| `/events/<slug>/manage` | Organisers | Settings, players and their decks, pairing a round, results |
| Home screen | Players | "My matches" replaces the League button's list: leagues and tournaments together, with deadlines |

- **Registering**, or accepting an invitation, is a button on the event page, for members of the Ashes Discord (stage 4b). The deck is chosen with the deck picker players already use, and can be replaced until the deadline.
- **Organisers see who has no deck**, or an illegal one. The check is the lobby's own in `selectDeck`, moved to a function both can call, plus unreleased cards. The first five is chosen in the game, so chained cards in it are only a warning.
- **Late changes:** organisers can add a player, reopen one player's deck or drop someone at any time, and it goes in the log.

The server decides what is revealed, not the page. `GET /api/game/:id`, its `/chat` and `/replay` need no login today, so they must refuse a match that isn't revealed yet, except to its own players and the organisers.

## Stages

Each can be released on its own.

### 1. Stop losing league data (built)

**Don't run a copy of `deleteOldReplays.js` from before this.** Best deployed before the first PHX pairings of 2027 on 4 January, so that the whole season's decks and replays are kept.

- The changes to `deleteOldReplays.js` and `deleteGame.js` above.
- Both deck lists are stored on a league game as it starts, as `decks` in its record, without their descriptions. Lists of games leave them out, and `GET /api/game/:id` does until the game has finished.
- A league pairing counts as played only when its game has a winner.
- The lobby looks up the pairing by id in the leagues' last two rounds, checks that the user is in it, and sets the game up itself (`server/leagueGames.js`). A refusal is shown to the player.

### 2. League pages (built)

- `/leagues/phx` and `/leagues/ffl`: rounds with their pairings and results, a list of games with replay and game report links, and standings (by year for PHX, by period for FFL).
- Games from before 2024 are listed without a round, and those whose replay has gone without a replay link.
- PHX's standings are in order of wins, and FFL's of games played, as it rewards joining in.
- Every game with the league's label and a winner counts in the standings, with or without a pairing, as players whose Discord names aren't linked make their league games by hand. A bye doesn't count as a win.
- The saved decks aren't shown yet: that comes with the event page in stage 4.

### 3. Events, with the leagues moved in (built)

- The three collections and `EventService`, which the league pages, the League panel and Play now read.
- The lobby (`server/LeagueSync.js`) copies the bot's rounds in, all past ones the first time it starts and new ones every two minutes: an event for each PHX year from 2023, and one for FFL. There is no script to run, as doing it again changes nothing.
- It finds each Discord name's user from the bot's links, or else from the player's games: the opponent of a known player. The rest keep the Discord name, for an organiser to link (stage 4).
- Every match gets its result, with blood points, as its game ends, or from the next sync if that was missed.
- Play sends `playmatch`: the second player to press it joins the first one's game. When both players are known by their links, no one else can join.
- The tiebreakers under Standings wait for stage 5, as only tournaments use them.

### 4. Tournaments: create, register, decks (built)

- The menu's Events opens `/events`, the tournaments, with the two leagues beside it. A tournament has its page (`/events/<slug>`) and its organisers' page (`/events/<slug>/manage`): players, settings, organisers and the log.
- Someone with `canManageTournaments` creates a draft, which only its organisers see, then opens registration, starts it and finishes it, or cancels it. Naming someone as an organiser lets them manage that one tournament, without the permission. An admin can manage them all.
- Players register themselves until registration closes, or accept an invitation until the start. An organiser can invite people, register them directly, drop or remove them and put them back. For a tournament that names a year of PHX, they tick the names in its standings. The league's page and the tournament link to each other.
- A deck is submitted as a copy, checked as the lobby checks it (`server/deckStatus.js`) and for unreleased cards. After the deadline an organiser can let a player submit one more; someone registered after it can submit one anyway. A tournament that requires decks doesn't start while a player has none.
- Decks are shown to everyone when the tournament finishes (closed lists), or when it starts (open lists): the setting is fixed once there is a deck. "After each round" comes with the rounds. A cancelled tournament's decks stay hidden.
- League pages: the decks of a game played since stage 1, and for organisers a Names tab, where they say which user a Discord name is if the bot has no link. That holds for new years too, until the bot has a link.
- The site doesn't pair or record anything for a tournament yet, so one run now would be paired and scored elsewhere. Stage 5 needs `EventService.findMatch` and the lobby's `onPlayMatch`, which take the game's settings from the league, to take a tournament's, with the submitted decks; and `GET /api/game/:id` with its chat and replay to refuse a match that isn't revealed.

### 4b. Discord membership (built)

A tournament player must be a member of the Ashes Discord server, and a league player must have the league's role. The aim is the fewest steps: a member of the server who is new to this presses one button, approves it on Discord and comes back signed up.

**Linking an account** (built)

- Discord's OAuth2, with the scope `identify`. The lobby stores the Discord user id and name on the user. The id is what counts, as names change. One Discord account links to one Ashteki user, by a unique index.
- There is no separate step to link first. Register, Accept and Join start it when it is needed, and finish what was asked for on the way back. The profile's Account tab shows the link and can remove it, but not while the user is registered in a tournament that hasn't finished.
- The way back carries a random `state`, saved with the user and what they asked for, used once and expiring after a few minutes, so that nobody can link their Discord account to someone else's user.
- The player's access token is used once, to ask who they are, and given up. Whether they are a member is asked with the bot's token and the stored id, so no player's tokens are kept.

**Registering for a tournament** (built)

| The player | What happens on Register or Accept |
| --- | --- |
| Linked, and a member | Registered at once |
| Not linked, but a member | Approves on Discord, and comes back registered |
| Not a member, linked or not (known once linked) | Not registered: "You need to be in the Ashes Discord to play", with the invite link. They join it and press Register again, already linked |
| Joined, but hasn't accepted the server's rules (`pending`, if the server has membership screening) | The same, told to accept the rules |
| Any, when Discord can't be reached | Not registered: "try again shortly" |

- The check is in `TournamentService`, before the player is written, so nobody holds a slot while they sort Discord out. The room left and the registration deadline are checked after the trip to Discord, as the last slot may have gone by then.
- An organiser can't register someone who isn't linked and a member. They can invite them, and an invitation doesn't take a slot.
- Organisers see each player's current Discord name beside the username.

**Staying a member** (built)

- The lobby checks the players of open and running tournaments every 15 minutes, and all of them again as the organiser starts one. If that finds someone missing, they lose their place and it doesn't start, so that the organiser can look at who is left.
- Someone who has left the server before the start loses their place, which goes in the log, and the slot is free again. They can register again while registration is open.
- Once a tournament is running, the organiser is told and decides, as dropping a player affects their opponent.
- Only a clear answer from Discord that they aren't a member counts. An error or no answer removes nobody.

**Leagues** (built)

| Wants to | On the site | In Discord |
| --- | --- | --- |
| Join, for the first time | Join, approve on Discord, done (someone not in the server joins it first, as above) | `!phx join`; the bot replies with a link that does the same |
| Join, once linked | Join | `!phx join` |
| Leave, with no match to play | Leave, and confirm | `!phx drop` |
| Leave, with a match to play | "Leave after this match" or "Leave now" | `!phx drop`, which is the first of these |

- A league's page says whether the viewer is in it, asked of Discord rather than saved, with Join or Leave.
- Joining says that they will be paired in the next round.
- **Leaving names any match they still have to play.** Both buttons take the role away at once, so that they aren't paired again. They differ in the match:
    - "Leave after this match" keeps it open. Play needs the player to be in the match, not to have the role, so it works as before, until the round is no longer one of the league's last two.
    - "Leave now" gives it up: it gets the result `noresult`, can't be played any more, and the opponent is told in the league's channel. It is refused while the player is in a game for it. It doesn't change the standings, which count games.
- **Linking is required.** Joining needs it, on the site or by `!phx join`: the bot asks the lobby whether the Discord id is linked, and if not replies with the link instead of giving the role. Coming back from Discord gives the role, so it is still one trip.
- Players who have the role already when this arrives keep it, and are still paired. Play asks those not linked to approve on Discord, then goes on to their match. Tell the leagues before it is released.
- Someone who leaves the server loses its roles, and so is out of the leagues, with nothing to do on the site.
- Verified ids replace the matching of names (`namelinks`, and the Names tab) for rounds that have ids. Earlier rounds keep the links they have. A player with an id is a record of their own (`key` is `id:<Discord id>`), so two members can share a display name. Until they link, the bot's `!link`, an organiser's link or their games still say who they are.

**What it needs**

- **The bot saves Discord ids in each pairing**, beside the names (built, not deployed). Deployed before the first PHX pairings on 4 January 2027, it covers the whole season. **Deploy Ashteki with stage 3 first**: the version before it sends every field of a pairing to anyone, without a login, so it would publish the ids. They are `player1Id` and `player2Id` on a pairing (none for a bye). `LeagueSync` finds users by id where there is one, and copies a round again if it was first copied without its ids (`withIds` on the round).
- **The sign-in is the bot's own Discord application**, so that there is one to look after. It needs a redirect URL for the site, and one for local work.
- **The bot's permissions** in the server: Manage Roles and Send Messages, which it uses already. Checking a member needs none. Its own role must stay above the two league roles.
- **Lobby settings**, as environment variables: the client id and secret, the bot's token, and the ids of the server, the two roles and the leagues' channels. The token can manage roles, so it is never sent to a client or logged. Without the settings linking isn't offered and tournaments don't check membership; for local work the API's address is a setting too, so it can be a stand-in.
- **A way for the bot to ask the lobby** whether a Discord id is linked, with a secret the two share. If the lobby doesn't answer, the bot says to try again shortly. It is `GET /api/discord/accounts/<Discord id>`, which answers only whether it is linked.
- `DiscordService` for the calls, following `PatreonService`, respecting Discord's rate limits.

**To release the leagues' part**, once the leagues have been told:

1. Set on the lobby: `DISCORD_PHX_ROLE_ID`, `DISCORD_FFL_ROLE_ID`, `DISCORD_PHX_CHANNEL_ID`, `DISCORD_FFL_CHANNEL_ID`, and `DISCORD_LOBBY_SECRET` (any long random text). Setting a league's role id is what turns this on: without it the league's page only points to Discord and Play doesn't ask players to link. Without a channel nobody is told of a match given up.
2. Deploy the lobby. It can be deployed before the leagues are told, if the role ids are left until then.
3. Set `ASHTEKI_SECRET` on the bot to the same secret (and `ASHTEKI_URL` if it isn't https://ashteki.com), and deploy it. Without the secret `!phx join` works as before.

**Order:** the bot's ids; linking; the tournament check; the leagues' Join and Leave. Tournaments already open when the check arrives need their players to link: ask them, and don't remove anyone for not being linked until the organiser starts it.

### 5. Tournaments: rounds (built)

- `TournamentRounds` (`server/services/TournamentRounds.js`) has the rules; `server/events/standings.js` the standings and the top cut's bracket.
- A round isn't stored until it is published: the organiser's page has the draft, and the server checks that it still has every player once. A draft is lost if the page is closed.
- Play makes the match's game with the tournament's settings and the submitted decks, which can't be changed. The home screen's League button lists the player's tournament matches too, with the opponent's Discord name.
- An organiser can correct any result while the tournament runs, except one that a later round of the top cut was paired by. A top cut has 4 or 8 players, and its matches need a winner.
- The last tiebreaker is a lot drawn from the player's record id, so it is the same each time and nothing is stored.
- The game's record, chat and replay (`GET /api/game/:id`) are refused by the reveal setting, except to its players and organisers, and to everyone while it is being played. "By round" shows a round's games as it closes, and the submitted decks as the first round does.
- A dropped player's open match stays open, for the organiser to give a forfeit.
- Swiss pairing in a pure module, `server/events/swiss.js`, starting from the bot's `NamePairer` (lowest penalty search) with a penalty for a difference in record. The organiser sees the draft, swaps players if needed, sets the deadline and publishes. Closing a round, early or late.
- Results, corrections, forfeits, byes and standings; then the top cut bracket (first plays last).
- The reveal setting.

Try stages 4 and 5 with a small friendly event, well before the 2027 Collection of Ashes in October or so: that is the date to have them ready for.

### 6. Later, if wanted

- New rounds and results posted to Discord through a webhook.
- League pairing on the site, with the bot's commands calling it ("The Discord bot", above). Joining and leaving, and the bot storing Discord ids, are in stage 4b.
- Best of three, round robin, agreed match times, reminders by email.
- Decks hidden from an organiser who is playing.

## Tests

- `standings.js` and `swiss.js`: each tiebreaker, byes, dropped players, odd groups, and no repeat opponents over a whole simulated event.
- `EventService`: each status change, the deadlines, closing a round with matches open, a new PHX event at the new year, and that a submitted deck doesn't change when the player's does.
- The lobby: only the match's players get in, both pressing Play gives one game, a saved and restored pending game keeps its match, a game without a winner leaves the match open, and a missed result is picked up.
- The API: every organiser action refused to others, and nothing shown before it is revealed, including by game id.
- Discord membership, with a stand-in for Discord: a member, someone who has left, one still `pending`, an error (which registers and removes nobody), a second user linking the same account, a `state` that is used, expired or another user's, and the last slot going while a player is approving. Leaving a league each way: the match stays playable, or is closed with the opponent told.
- `deleteOldReplays.js` and the import script against a test database.

`CLAUDE.md` gets the new collections, service and pages as each stage is built.
