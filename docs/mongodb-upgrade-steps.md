A Render private MongoDB is a private service that runs a Docker image, with its data on a persistent disk. To upgrade it, you change the image's Mongo version and redeploy. Mongo can't jump several versions at once: it only starts on data files from the version just before. So you go up one major version at a time, and after each step you tell Mongo to finish moving to that version.

The path from 4.2: **4.2 → 4.4 → 5.0 → 6.0 → 7.0 → 8.0.** You can stop anywhere. 4.4 is enough for driver 7, but MongoDB no longer supports 4.4, 5.0 or 6.0, so aim for 7.0 or 8.0. Driver 6 works with all of these, so the site keeps running during the upgrade.

### 1. Back up first
- In the Mongo service, open **Disks** and check there's a recent snapshot. Render takes them daily and can restore one.
- If you can, also make a dump from the Mongo service's **Shell**: `mongodump --out /data/db/backup-4.2`. For more safety, copy it off the box or dump from another machine.

### 2. Check where it's at
In the Mongo service's Shell (4.2 and 4.4 come with the old `mongo` shell):
```
mongo --eval 'db.adminCommand({ getParameter: 1, featureCompatibilityVersion: 1 })'
```
It should report `"4.2"`. If it reports something lower, set it to 4.2 first (step 3 with `"4.2"`).

### 3. Each step
1. Change the version in the service's image. If it's built from a repo, change the `FROM` line in its Dockerfile (e.g. `FROM mongo:4.2` → `FROM mongo:4.4`) and push. If it's a prebuilt image, change the tag under **Settings → Image**. Deploy.
2. Wait until it's up and the logs show no errors. The lobby reconnects by itself now.
3. Finish the move to the new version, using that version's number:
   - 4.4 and 5.0: `mongo --eval 'db.adminCommand({ setFeatureCompatibilityVersion: "4.4" })'`
   - 6.0 and later: `mongosh --eval 'db.adminCommand({ setFeatureCompatibilityVersion: "7.0", confirm: true })'`. 6.0 removed the old `mongo` shell, so use `mongosh`, which comes with the image. 6.0 itself doesn't need `confirm: true`; 7.0 and 8.0 do.
4. Check the site works, then do the next version.

### Things to watch
- **Deploying restarts Mongo**, and a service with a disk stops before the new one starts. Expect a minute or so of downtime per step. Games and logins fail meanwhile, so do it when `/api/status` shows nothing running.
- **From 5.0 on, Mongo needs a CPU with AVX.** If it crashes at startup with an "illegal instruction" error, go back to the 4.4 image. Your data stays usable, because you only finish the move in step 3.
- Undoing a step after step 3 is awkward. Before step 3, you can just redeploy the previous image.
- Data, users and the `test` database all stay as they are, so `MONGO_URL` doesn't change.

Once it's on 4.4 or later, we can go back to driver 7. I haven't seen how your Mongo service is set up (a Dockerfile in a repo, or an image tag). If you tell me which, or show me the Dockerfile, I can give you the exact change for each step.