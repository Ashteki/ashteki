# Moving production to MongoDB Atlas

Production is a self-hosted MongoDB 4.4 on Render, holding about 440 MB uncompressed (December 2026), 395 MB of it `games`. The target is an Atlas **Flex** cluster (5 GB limit, 500 operations a second). Atlas's live migration needs MongoDB 6.0 or later, so the data moves by `mongodump` and `mongorestore`. We found no statement from MongoDB that a 4.4 dump restores into the version Atlas runs, so the rehearsal has to prove it.

Only the lobby (and the scripts) use the database; game nodes don't. The league database (`LEAGUEDB_URL`) is already on Atlas and isn't part of this.

## 1. Before

1. Deploy the indexes and the chat changes in the services, and check the site works.
2. Create the Flex cluster in the cloud region nearest the Render services.
3. Create a database user with `readWrite` on `test` only, and a long password of letters and digits (anything else must be percent-encoded in the URL).
4. In Atlas's IP access list, add the lobby's outbound ranges (Render: the service's **Connect** menu, **Outbound** tab), and the Mongo service's if they differ (only needed for the restore, so remove those after the move). Other Render customers share these ranges, so the password is what protects the data.

## 2. Rehearse

The Mongo service is private: nothing outside Render can connect to it, but it can connect out. So the dump and the restore both run in its own Shell on Render, which sends the data to Atlas. Keep the service running throughout.

First check that the disk has room for the dump (compressed, so well under the 440 MB; a full disk could stop the live database) and that the tools are there (the official `mongo:4.4` image should have them):

```
df -h /data/db
which mongodump mongorestore
```

Then dump and restore. `ATLAS_URL` is the cluster's `mongodb+srv://` address with the user and password, without a database name:

```
mongodump --db test --gzip --archive=/data/db/atlas.gz
read -rs ATLAS_URL
mongorestore --uri "$ATLAS_URL" --gzip --archive=/data/db/atlas.gz --nsInclude 'test.*' --drop
```

`read -rs` waits for you to paste the URL, and keeps it out of the shell history. `--drop` replaces the collections in **Atlas**: check the URL is the Atlas one.

If the disk is short of space, send the dump straight to Atlas without a file (after the same `read -rs ATLAS_URL`). Check the output of both commands, as a dump that stops part way still restores what it sent:

```
mongodump --db test --archive | mongorestore --uri "$ATLAS_URL" --archive --nsInclude 'test.*' --drop
```

If the restore can't connect or refuses the server's version, use a newer release of the MongoDB Database Tools.

Then:

- Time both commands: that is most of the downtime.
- Compare the document counts per collection on both sides, and the restore's final line for failures.
- Run a local lobby with `MONGO_URL` set to the Atlas URL ending in `/test` (add your own IP address to the access list for this). Log in, and open the decks, match history and a replay. This writes to the Atlas copy, which the real move replaces.

## 3. Move

1. Pick a quiet time, with nothing running in `/api/status`. Announce it.
2. Suspend the lobby on Render, so nothing writes to the old database. Suspend the game nodes too, but not the Mongo service.
3. Run the dump and restore again, as in the rehearsal.
4. Compare the counts.
5. Set the lobby's `MONGO_URL` to the Atlas URL **ending in `/test`**, and the same on any other service that has the variable.
6. Resume the lobby and the nodes. Check logging in, decks, and that a finished game appears in the match history.

## 4. After

- Keep the old Mongo service, unused, for two weeks. To go back, set `MONGO_URL` to the old address; anything saved in Atlas since the move is lost unless copied back.
- Check Atlas's backups are running, and watch its operations per second and the bill for the first few days.
- Then delete `/data/db/atlas.gz` with the old service.
- `cards` and `precon_decks` are no longer read (the data comes from files) and can be dropped.
