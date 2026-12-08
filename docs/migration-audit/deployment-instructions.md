# Deployment, monitoring and rollback instructions

Written 8 Dec 2026. Nothing here has been run on production. Production steps need the owner's explicit approval.

## 1. How deployment works

- cPanel → **Git Version Control** → the repository → **Pull or Deploy** → **Update from Remote** → **Deploy HEAD Commit**.
- `.cpanel.yml` runs `deploy/cpanel-deploy.sh`, which decides the target from the **folder name of the cPanel clone**:

| Clone folder name | Deploys | Frontend goes to | API app goes to |
|---|---|---|---|
| anything without "production" (the existing clone) | **staging** | `/home/leabridg/new.stationbicycles.co.uk` | `/home/leabridg/staging-api-app` |
| contains "production", e.g. `/home/leabridg/repositories/station-production` | **production**, only if `~/station-production-deploy.conf` exists | `FRONTEND_PATH` from that file | `BACKEND_PATH` from that file |

Safety checks in the script (tested 8 Dec 2026 with throwaway folders):
- a production clone without the config file copies nothing;
- the API folder may not be inside a web root (`public_html` or the frontend folder), so source code can never be downloaded;
- the staging build must call `staging-api`; the production build must call `api.` and must **not** contain `staging-api`;
- `api.stationbicycles.co.uk` is never deployed to by the staging clone.

## 2. Staging (can be done now)

1. Finish the one-time setup in `staging-isolation-setup.md` (Atlas user, cPanel domain `staging-api`, Node app, environment variables).
   Status 8 Dec (afternoon): done. `https://staging-api.stationbicycles.co.uk/api/health` is online in staging mode, with valid SSL.
2. In cPanel Git: **Update from Remote**, then **Deploy HEAD Commit** on branch `phase2-staging`.
   - The existing clone tracks `main`. Either switch its branch to `phase2-staging` in cPanel ("Checked-Out Branch"), or merge `phase2-staging` into `main` first.
   - Do this only after step 1. The new staging build calls `staging-api`, so the staging site cannot load products until that API is running.
3. Upload the images to the staging API: copy `/home/leabridg/api.stationbicycles.co.uk/public` to `/home/leabridg/staging-api-app/public` with cPanel File Manager → Copy. This is a copy; the original is not touched.
4. Repair the mangled image names **in the staging copy only**, from cPanel → Terminal:
   ```
   cd ~/staging-api-app && node src/scripts/fixImageFilenames.mjs public/images/uploads
   node src/scripts/fixImageFilenames.mjs public/images/uploads --apply
   ```
5. Run the test suite from this PC, in `backend/`:
   ```
   node src/scripts/finalTestSuite.mjs --site https://new.stationbicycles.co.uk --api https://staging-api.stationbicycles.co.uk --expect staging --images 5000
   ```
   Every group must pass except known image gaps listed in `image-recovery-report.md`.
6. Manual tests on staging: place an order, send a contact message, book a service. Check that each email arrives at the test inbox with `[STAGING for …]` in the subject, and appears in Admin → Email Log.

### Keep-alive for the email retry worker

Passenger stops an idle Node app after a few minutes. Queued email retries run inside the app, so they pause while it sleeps. They are not lost: they run when the next request wakes the app. To keep retries timely, add a cron job in cPanel → **Cron Jobs**:

- Common setting: every 5 minutes (`*/5 * * * *`)
- Command (staging):
  ```
  /usr/bin/curl -fsS -o /dev/null https://staging-api.stationbicycles.co.uk/api/health
  ```
- For production, add the same line with `https://api.stationbicycles.co.uk/api/health`, after the production switch.

## 3. Production (needs approval; do not start before the checklist items in C are approved)

### 3.1 Why a new production API app is needed

Today `https://api.stationbicycles.co.uk/src/server.js`, `/package.json`, `/loader.cjs`, `/package-lock.json`, `/tmp/restart.txt` and `/node_modules/…` can be downloaded (HTTP 200). `.env` is blocked (403). The cause: the Node app's folder is the web root of `api.stationbicycles.co.uk`.

No password or key is in those files, but the code shows how the API works, and it should not be public. The fix is the same layout used for staging: the app lives outside any web root.

### 3.2 Steps (each needs your go-ahead)

1. **Backup** (T-1 day):
   ```
   node src/scripts/backupDatabase.mjs station_bicycles "D:\Web development\Station-Bicycles-backups"
   ```
   Also take a HAW full account backup (cPanel → Backup → Download a Full Account Backup), and screenshot the IONOS DNS page.
2. **Atlas:** create user `station_production` with readWrite on the production database only (for example `station_bicycles_live_YYYYMMDD` from the data refresh in `database-migration-report.md`).
3. **cPanel → Setup Node.js App → Create:** application root `station-api-app` (outside `public_html`), application URL `api.stationbicycles.co.uk`, startup file `loader.cjs`.
   This replaces the current app for `api.`. **It changes `api.stationbicycles.co.uk`, so it needs your explicit approval.**
   Environment variables:
   - `APP_ENV=production`, `NODE_ENV=production`, `TRUST_PROXY=1`;
   - `MONGODB_URI` with the new production user;
   - a new `JWT_SECRET`, generated as in `staging-isolation-setup.md`;
   - `CORS_ORIGINS=https://www.stationbicycles.co.uk,https://stationbicycles.co.uk`;
   - `PUBLIC_SITE_URL=https://www.stationbicycles.co.uk`;
   - SMTP settings and `SHOP_NOTIFY_EMAIL`.
   - **No `EMAIL_REDIRECT_TO`.** The API refuses to start in production if it is set.
4. **Production frontend build**, on this PC:
   In PowerShell, in the repository folder:
   ```
   cd frontend; npm run build:production; cd ..ackend
   $env:PRERENDER_DIST_DIR='../frontend/dist-production'; $env:PUBLIC_API_URL='https://api.stationbicycles.co.uk'; npm run seo:prerender
   ```
   `MONGODB_URI` must point at the production database for the prerender. Then commit `frontend/dist-production` on a `production` branch.
5. **cPanel Git:** clone the repository a second time into a folder named `station-production`, on branch `production`. Create `~/station-production-deploy.conf`:
   ```
   FRONTEND_PATH=/home/leabridg/stationbicycles.co.uk
   BACKEND_PATH=/home/leabridg/station-api-app
   ```
   Use the real document root HAW gives the main domain once it is added in cPanel → Domains. The folder above is an example; HAW must confirm it.
6. **Test before DNS:** add `69.72.244.203 www.stationbicycles.co.uk stationbicycles.co.uk` to `C:\Windows\System32\drivers\etc\hosts` on one PC only. Run:
   ```
   node src/scripts/finalTestSuite.mjs --site https://www.stationbicycles.co.uk --api https://api.stationbicycles.co.uk --expect production --dist ../frontend/dist-production --images 5000
   ```
   Then remove the hosts line.
7. **Switch (your explicit approval only):** see the DNS table in `FINAL-MIGRATION-PACKAGE.md`. Only `@ A` and `www A` change.
8. **After the switch:** AutoSSL for root and www; re-run the test suite; Search Console steps (final-readiness-report 5.2); add the production keep-alive cron.

## 4. Rollback

| What failed | Rollback | Time |
|---|---|---|
| A staging deploy | cPanel Git → deploy the previous commit, or branch `rollback/pre-phase3` (commit `d39b5b8`, the version deployed before this work) | minutes |
| Production code after the switch | redeploy the previous `production` commit | minutes |
| Production data | restore the backup into a **new, empty** database with `restoreDatabase.mjs`, then point `MONGODB_URI` at it. Never restore over the live database. | 10–20 min |
| The whole switch | at IONOS set `@ A` and `www A` back to `217.160.0.79`. With TTL 300 this reaches most visitors in 5–15 minutes. MX, SPF, DKIM, DMARC and autodiscover never change, so email is unaffected. | 5–15 min |

Caveat, checked 8 Dec 2026: the old site still shows "Access denied for user 'dbu5401793'…" on every page. A DNS rollback only helps after IONOS fixes its database.
