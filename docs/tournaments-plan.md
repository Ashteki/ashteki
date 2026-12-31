# Tournaments and leagues

Tournaments run on the site: an organiser creates one, players register and submit decks, the organiser pairs each round, and the games played record their own results. The Phoenix League (PHX, also PL) and the First Five League (FFL) use the same records, and have pages with their rounds, games, replays and standings. Nothing recorded for a tournament or league is ever deleted.

`CLAUDE.md` says where the code is. This document has the current position, how things work, why, and what is left.

## Where it stands (28 December 2026)

| Stage | What | State |
| --- | --- | --- |
| 1 | League games keep their decks and replays; pairings are checked | Released |
| 2 | League pages | Released |
| 3 | Events: the permanent record, with all past league rounds | Released |
| 4 | Tournaments: create, register, submit decks | Released |
| 4b | Linking Discord accounts; tournament players must be in the Ashes Discord | Released |
| 4b | Joining and leaving the leagues on the site | Released. Off until its settings are made |
| 5 | Tournament rounds, results, standings and a top cut | Released |
| 6 | Extras (below) | Not started |

The Discord bot (`ashes-carousel-bot`, a separate repo) has two changes: saving players' Discord ids with each pairing and asking the site whether someone who uses `!phx join` or `!ffl join` is linked. They join either way, and those not linked are reminded to link before their first match.

### Next steps

1. Check that the bot's latest version is deployed before the first PHX pairings of 2027 on **4 January**, so that the whole season has Discord ids.
2. Tell the leagues that players will have to link their Discord account, then turn on joining on the site ("Turning on the leagues' part", below).
3. Run a small friendly tournament with real players, with a top cut.
4. Be ready for the Collection of Ashes in about October 2027.

### The practice run (28 December 2026)

Two tournaments were played through on a local copy of the site, with a stand-in for Discord: nine players, submitted decks, three Swiss rounds and a top 4 with real games, mostly conceded at once; and eight invited players with no decks, two Swiss rounds and a top 8 with results entered by the organiser. Pairing, byes, drops, forfeits, corrections, standings, the cut, and who sees the decks and games all worked. Still untried: a phone, a whole game played to the end, and real Discord.

It found four small problems, since fixed: a Play sent just as the player connected was ignored; a finished tournament's page didn't say who won, and still said "You are playing"; the log left out players dropping out by themselves; and the number of rounds suggested went down as players dropped out.

Backups matter as much as the code. The production database is one self-hosted MongoDB. The move to Atlas (`docs/atlas-migration.md`) brings backups: check that their retention is long enough, and until then take a regular `mongodump` of the event collections and their games.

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
- **The Collection of Ashes** is an invite-only tournament made from the year's PHX event: the organiser ticks players in its standings.
- **Who a player is** comes from their linked Discord account where the pairing has Discord ids, or else from the bot's `!link`, an organiser (the Names tab of the league's page) or the games they played.

### Joining and leaving

Being in a league is having its Discord role, so the site keeps no list and its buttons do the same as the bot's commands. Joining on the site needs a linked Discord account and membership of the server; the bot's commands don't need the link, only remind people of it. Someone who has a match to play chooses:

- **Leave after this match**: they aren't paired again, and the match stays open. `!phx drop` does this.
- **Leave now**: the match is closed as given up, and the opponent told in the league's channel. It doesn't change the standings. It is refused while they are in a game for the match.

Players who already have the role keep it. Play asks those not linked to approve it on Discord, then goes on to their match.

### Turning on the leagues' part

1. Set on the lobby `DISCORD_PHX_CHANNEL_ID` and `DISCORD_FFL_CHANNEL_ID`, where opponents are told, and `DISCORD_LOBBY_SECRET`, any long random text.  
DISCORD_FFL_CHANNEL_ID = 930544374721429514  
DISCORD_PHX_CHANNEL_ID = 1053344821919621230
2. Once the leagues have been told, set `DISCORD_PHX_ROLE_ID` and `DISCORD_FFL_ROLE_ID`. **These turn it on**: without a league's role id its page only points to Discord, and Play doesn't ask for a link.  
DISCORD_PHX_ROLE_ID = 1110722675447439470  
DISCORD_FFL_ROLE_ID = 931233292890537995
3. Set `ASHTEKI_SECRET` on the bot to the same secret, and `ASHTEKI_URL` if the site isn't https://ashteki.com. Without the secret `!phx join` doesn't remind anyone to link.

The bot needs the Manage Roles and Send Messages permissions, and its own role must be above the two league roles. For local work, use a stand-in for Discord (`apiUrl` and `authorizeUrl` in the config), not the real server.

## Decisions

| # | Decision |
| --- | --- |
| **T1** | Leagues and tournaments share one model, the *event*. They differ in how players join and are paired |
| **T2** | `canManageTournaments` also lets its holder give players alt arts. That is intended: organisers are trusted |
| **T3** | Swiss pairing by the organised play rules, which the organiser can change, then an optional top cut |
| **T4** | Rounds have a deadline, not a time for each match, and it is only a guide |
| **T5** | Leagues don't collect decks: a game's decks are recorded as it starts |
| **T6** | A replay shows both hands and decks, so it follows the same setting as the decks |
| **T7** | Organisers may play, and still see every deck. The tournament's page says that they are playing |
| **T8** | A match is one game |
| **T9** | PHX starts again each year; FFL never ends |
| **T10** | The bot pairs the leagues, for now |
| **T11** | Entry is open or by invitation |
| **T12** | Tournament players must be in the Ashes Discord, so that places only go to people the organiser can reach |
| **T13** | Players join the server themselves. Adding them would need more permissions, from them and for the bot |
| **T14** | The Discord role is what says who is in a league |
| **T15** | Someone leaving a league chooses what happens to their match |
| **T16** | League players must link their Discord account too |
| **T17** | The bot stays a separate program, but is to have no league data of its own |

## Data

Three collections in the site's main database, through `EventService`:

- **`events`**: a league's season or a tournament, with its settings, organisers, rounds, top cut and log.
- **`eventPlayers`**: one for each player in an event, with the user's id as well as the name, their status and their submitted deck.
- **`eventMatches`**: one for each pairing, byes included, with its result. Its `pairingId` is its game's `pairing.id`.

How the records are kept:

- No code deletes them. A tournament is cancelled, a player dropped or removed, and a result corrected, with the one before in the log.
- `deleteOldReplays.js` and `deleteGame.js` leave league and tournament games alone, and `renameuser.js` updates the event records too. **Don't run copies of these scripts from before stage 1.**
- Someone who asks for their account to be erased has the name replaced in the records, and the results stay.
- If the lobby or database is down as a game ends, the lobby finds its result later: it looks every two minutes.
- Discord ids of league players are never sent to clients.

## What is left

**The bot becomes a front end** (T17). It is still its own program, as it keeps a connection to Discord open that each deploy of the lobby would drop, and much of it has nothing to do with the leagues.

1. The lobby pairs the leagues, with their own rule (random, avoiding recent opponents), from the members who have the role. `!phx pair`, `latest` and `previous` ask the lobby. Not before the season has started on 4 January.
2. The bot's database, the copying of its rounds and `!link` are then retired, once all its rounds and links have been copied.

The cost is that pairing a league needs the lobby to be up.

**Stage 6, if wanted:**

- New rounds and results posted to Discord.
- Best of three, round robin, agreed match times, reminders by email.
- Decks hidden from an organiser who is playing.
