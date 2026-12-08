# Production deployment checklist

8 December 2026. **Updated after the June 2026 data refresh: see `FINAL-AUDIT-2026-12-08.md` for the current state and order of steps.** Production now uses a new database `station_live_20261207` (June 2026 data, created in Step 2 on your approval). `station_bicycles` (May 2024) is kept untouched as the rollback copy. The `production` branch must be rebuilt from the new data (Step 3) before step A10. `main` is untouched.

**Status: technically ready.** The live staging test on HAW passed on 8 Dec 2026 (14:35–14:40):

| Check | Result |
|---|---|
| Order | Pending/Unpaid, no duplicate |
| Order email to the customer | sent first attempt, redirected to the test inbox |
| Order email to the shop | sent first attempt, redirected to the test inbox |
| Contact enquiry email | sent first attempt, redirected to the test inbox |
| Service booking email | sent first attempt, redirected to the test inbox |
| Payment recording | refused without a note, recorded with a note |
| Database | saved only to the staging database |

The test data was deleted afterwards.

**Done on 8 Dec 2026 (no live system changed):**
- New production database `station_live_20261207`, created with `createProductionFromImport.mjs`:
  - June 2026 data: 878 products, 225 categories, 19 pages, 2,221 customers;
  - the 6 admins and the shop settings, read from `station_bicycles`;
  - the crank image path fix;
  - all indexes.
- Backup of the new database: `station_live_20261207-2026-12-08T15-46-24-048Z`.
- `station_bicycles` is unchanged (1,246 products) and remains the rollback copy.
- Branch `production` rebuilt from the new database and pushed (`c4b6be29`):
  - 1,097 pages, sitemap 1,078 URLs, 14 redirects;
  - calls `api.stationbicycles.co.uk` only;
  - GTM, Ads and Pixel IDs present; Search Console files present.
- The deploy script removes pages left over from earlier builds.
- `main` is untouched.

**Checked on 8 Dec 2026:** the HAW server does not yet serve `stationbicycles.co.uk` (empty page and another site's expired certificate). Steps A7–A11 are still to do.

⛔ marks steps that need your explicit approval at the time.

---

## Risks to accept before launch

### R1. (Superseded) Product data from May 2024

Solved by the June 2026 export of the live shop database (`dbs12930163`): 457 of the 462 pages live in 2025 are covered. The table below describes the old May-2024 position and is kept for reference only.

| What is missing or out of date | Size | Effect | How it is limited |
|---|---|---|---|
| Pages created on the old site after May 2024 | **146 addresses: 68 categories, 78 products** (`post-may-2024-urls.csv`). Mostly used bicycles (45), tyres (17), parts (17), new bikes by type and brand (26), and new kids' categories by wheel size | These addresses return **404** after the switch. Any Google ranking they had is lost until the pages exist again. | Option A: wait for IONOS. Option B: launch, and re-create the categories in the admin later; same ID and path give the same URL. Option C: on your approval, add 301s from each one to its clear parent category (e.g. `/used-bicycles/…` → Used Bicycles), the closest genuinely relevant page. **Your choice.** |
| Prices and stock changed since May 2024 | unknown | Wrong prices or availability shown. 123 products are marked in stock. Used bikes are one-offs, so many are probably sold. | No payment is taken online, and the shop confirms every order by phone. Before launch, staff should check the in-stock list in Admin → Products and untick what is sold (15–30 min). |
| Products added since May 2024 | 78 known | Not on the new site | Add them in the admin when needed. |
| Customer accounts created since May 2024 | unknown | Those customers must register again. | Ordering works without an account. |
| Old-site order history | all | Not migrated (it was never in scope) | It stays in the IONOS database. |

**Safe to proceed on May-2024 data?** Yes, if you accept R1. Nothing is invented. Prices are confirmed by the shop before payment. The old database stays at IONOS and can be compared and imported later with the tools in `database-migration-report.md`, without overwriting anything.

### Other risks

| # | Risk | Mitigation |
|---|---|---|
| R2 | Idle Node apps take 8–30 s to wake up (measured), and the server is sometimes slow to accept connections | Keep-alive cron every 5 minutes (step 9). Ask HAW about the idle timeout. |
| R3 | 16 product photos missing (`image-recovery-report.md`) | A "no image" placeholder is shown. Fix after launch. |
| R4 | A few seconds to minutes of certificate warning right after the DNS switch, until AutoSSL runs | Switch at a quiet time and run AutoSSL immediately (step 14). |
| R5 | A DNS rollback returns visitors to the broken old site | Fix forward on the new site; rollback steps are below anyway. |
| R6 | Phone 020 8520 6988 (site, Google profile) vs 7557 (stored shop settings) | Tell me which is right before launch. |

---

## A. Preparation (no effect on the live site)

| ☐ | # | Step | Who | Exact screen |
|---|---|---|---|---|
| ☐ | 1 | Decide R1 (A, B or C) and R6 | you | — |
| ☐ | 2 | Back up the old website files | you | IONOS → **Hosting** → your package → **Webspace Explorer** → select all → **Download**. Or **SFTP & SSH** credentials + WinSCP → copy everything to `D:\Web development\ionos-webspace-backup\` |
| ☐ | 3 | Back up the DNS settings | you | IONOS → **Domains & SSL** → `stationbicycles.co.uk` → **DNS** → full-page screenshot, saved next to the webspace backup |
| ☐ | 4 | Back up the hosting configuration | you | HAW cPanel → **Backup** → **Download a Full Account Backup** → Home Directory → Generate; download when ready. Also screenshot cPanel → **Setup Node.js App** → api app → Edit (root, URL, variables) |
| ☑ | 5 | Production database user | you | Done (`station_production`, `readWrite` on `station_live_20261207`). Checked when the app starts in section B |
| ☐ | 6 | Atlas network access | you | **Security → Network Access**: entry `69.72.244.203/32` exists. Remove `0.0.0.0/0` only after the launch works. |
| ☑ | 7 | Main domain on HAW | you | Done: document root `/home/leabridg/stationbicycles.co.uk` (HAW answers for it; the folder is empty until step 10) |
| ☑ | 8 | Deploy settings file | — | Not needed any more: the production paths are built into `deploy/cpanel-deploy.sh` |
| ☐ | 9 | Keep-alive for staging, now | you | cPanel → **Cron Jobs** → Once Per Five Minutes → `/usr/bin/curl -fsS -o /dev/null https://staging-api.stationbicycles.co.uk/api/health` |
| ☑ | 10 | Copy the release onto the server | you | Done. cPanel has two clones of the same GitHub repository: `repositories/station-cycles` on branch **phase2-staging** (deploys staging) and `repositories/station-production` on branch **production** (deploys `/home/leabridg/stationbicycles.co.uk` + `/home/leabridg/station-api-app`). Keep each on its own branch. To release: open that clone → **Pull or Deploy** → **Update from Remote** → **Deploy HEAD Commit** |
| ☑ | 11 | Images for the production API | you | **File Manager** → `/home/leabridg/staging-api-app/public` → **Copy** → `/home/leabridg/station-api-app/public` | Done: 476 MB copied.
| ☑ | 12 | Final MongoDB backup | me | Done: `station_bicycles-2026-12-08T14-24-52-026Z` and `station_live_20261207-2026-12-08T15-46-24-048Z`. Repeat for `station_live_20261207` on switch day if admins changed anything |

## B. ⛔ Replace the production API (needs your approval)

**✅ Done 8 Dec 2026 (approved).** What actually happened:
- **Old app entry was broken.** Its Node folder had been moved on 7 Dec, so Edit failed.
  - The leftover folder was moved to `~/nodevenv-unused-station-api-app`.
  - The old entry was destroyed (files kept).
- **New app created:** Node 24.23.0, root `station-api-app`, URL `api.stationbicycles.co.uk`, startup `loader.cjs`.
  - Variables as in `deploy/production.env.example`.
  - Email: Gmail SMTP, `MAIL_FROM=Station Bicycles <pixxtechinfo@gmail.com>`, `SHOP_NOTIFY_EMAIL=info@stationbicycles.co.uk`.
- **Atlas user `station_production`:** `readWrite@station_live_20261207` only. It did not exist at first, so it was created.
- **Old files:** a full copy is in `~/api-old-backup`. The old source files were moved out of the public folder to `~/api-old-docroot-files`; before that, `package.json` and `src/server.js` were publicly downloadable.
- **http → https:** a 301 redirect added at the top of `~/api.stationbicycles.co.uk/.htaccess` (copy of the previous file: `~/api-old-docroot-files/htaccess.before-https`). cPanel's Force HTTPS switch was unavailable.
- **Verified:**
  - health 200;
  - data from `station_live_20261207` (876 visible products);
  - categories, home data and images load;
  - CORS allows only the www and root origins;
  - no noindex header;
  - source files 404; http 301 → https.
- **Email delivery:** not yet verified; the real test order in section C checks it.
- **Rollback for this step:** the old app's folder no longer works on its own (its Node folder was gone before this change). Roll back with the data instead: point `MONGODB_URI` back to `station_bicycles`, or redeploy an earlier `production` commit.

**After launch (security):**
- Change the passwords that were shown in screenshots: Atlas `pixxtechinfo_db_user`, `station_production` and the Gmail app password. Update the app variables afterwards.
- Remove `readWriteAnyDatabase@admin` from the Atlas user `station_staging`; it only needs `readWrite@station_bicycles_staging`.

This changes `api.stationbicycles.co.uk`. Nothing uses it for real customers yet, because the old site doesn't call it.

1. cPanel → **Setup Node.js App** → the `api.stationbicycles.co.uk` app → **Stop App**.
2. Click **Edit** (pencil):
   - **Application root:** `station-api-app`
   - **Application startup file:** `loader.cjs`
   - **Environment variables:** exactly as in `deploy/production.env.example`:
     - `APP_ENV=production`, `NODE_ENV=production`, `TRUST_PROXY=1`;
     - `MONGODB_URI` with the `station_production` user and database `station_live_20261207`;
     - a **new** `JWT_SECRET` (generate it with the PowerShell line in the template);
     - `CORS_ORIGINS=https://www.stationbicycles.co.uk,https://stationbicycles.co.uk`;
     - `PUBLIC_SITE_URL=https://www.stationbicycles.co.uk`;
     - the SMTP settings (same as staging);
     - `SHOP_NOTIFY_EMAIL=info@stationbicycles.co.uk`.
   - **No `EMAIL_REDIRECT_TO`.** The API refuses to start with it in production.
   - **Save**.
   - If your cPanel does not allow changing **Application root** in Edit: write down the old app's settings, then click the trash icon to **remove the app**. This removes only the app entry, not its files. Then **Create Application** with the same URL `api.stationbicycles.co.uk`, root `station-api-app`, startup `loader.cjs` and the variables above.
3. **Run NPM Install** → **Start App**.
4. **File Manager** → `/home/leabridg/api.stationbicycles.co.uk`:
   - create the folder `/home/leabridg/api-old-backup`;
   - **move** (not delete) `src`, `package.json`, `package-lock.json`, `loader.cjs`, `node_modules`, `tmp` into it;
   - **leave `.htaccess` and `public` in place.**
5. cPanel → **Domains** → `api.stationbicycles.co.uk` → **Force HTTPS Redirect** on.
6. Cron (Once Per Five Minutes): `/usr/bin/curl -fsS -o /dev/null https://api.stationbicycles.co.uk/api/health`
7. **Me:** check:
   - `/api/health` returns 200;
   - `/src/server.js` returns 404;
   - CORS allows only the www and root origins;
   - no noindex header;
   - products load.

## C. Test the real production site before DNS (me + you)

1. On one PC, run Notepad as administrator → open `C:\Windows\System32\drivers\etc\hosts` → add this line and save:
   `69.72.244.203 www.stationbicycles.co.uk stationbicycles.co.uk`
2. **Me:** run the full suite with `--expect production`: all 1,757 old URLs, every image, redirects, 404s, security, no noindex, tracking IDs present, sitemap.
3. **You:** place one real order. Check that:
   - the shop email arrives at `info@`;
   - the customer email arrives at your own address;
   - Admin → Orders shows it as Unpaid.
   Then delete it.
4. Remove the hosts line.

## D. ⛔ Switch the domain (needs your approval)

| ☐ | # | Step |
|---|---|---|
| ☐ | 13 | **24–48 h before:** IONOS → DNS → edit `@` A and `www` A → TTL **5 minutes (300)**. Values unchanged. |
| ☐ | 14 | **Switch, at a quiet time:** IONOS → **Domains & SSL** → `stationbicycles.co.uk` → **DNS** → edit **`@` A**: `217.160.0.79` → **`69.72.244.203`** → Save. Edit **`www` A**: `217.160.0.79` → **`69.72.244.203`** → Save. **Touch nothing else.** These stay as they are: MX, SPF TXT, DKIM CNAMEs, `_dmarc`, `autodiscover`, `ftp`, `blog`, `api`, `new`, `staging-api`, and the nameservers. |
| ☐ | 15 | **SSL immediately** (AutoSSL can only validate after DNS points to HAW, so expect a few minutes of certificate warning; switch at a quiet time): cPanel → **SSL/TLS Status** → tick `stationbicycles.co.uk` and `www.stationbicycles.co.uk` → **Run AutoSSL**. Wait for the green padlock. |
| ☐ | 16 | **Me, live checks:** `https://www.stationbicycles.co.uk` 200 with a valid certificate. `https://stationbicycles.co.uk`, `http://` and `http://www` all → 301 → `https://www.stationbicycles.co.uk/`. Full suite. Tag Assistant: GTM, Ads and Pixel fire once per page, after consent. Email to `info@` still arrives (MX unchanged). |
| ☐ | 17 | **Search Console (you, `stationcyclesuk@gmail.com`):** the existing property stays verified (its verification files and meta tag are on the new site) → **Sitemaps** → `https://www.stationbicycles.co.uk/sitemap.xml` → Submit → **URL Inspection** → Request indexing for the home page and the top 10 pages. Do not remove properties, change ownership or use Change of Address. |
| ☐ | 18 | **Bing:** Bing Webmaster Tools → sign in with Google → **Import from Google Search Console**. |
| ☐ | 19 | **Monitoring (me):** days 1, 3, 7, 14, 28. Check Search Console Pages (404 and soft 404), clicks and impressions against the baseline, and Core Web Vitals. Re-run the suite on day 7. |
| ☐ | 20 | After 7 stable days: TTL back to 3600. Keep IONOS (files, database, hosting) for at least 30 days, and until you confirm. |

## E. Rollback (any time in the first 72 hours)

| Problem | Undo | Time |
|---|---|---|
| New API broken | Setup Node.js App → api app → Stop → Edit → Application root back to `api.stationbicycles.co.uk` → move the files back from `api-old-backup` → Start | 5 min |
| Bad data | Point `MONGODB_URI` back to `station_bicycles` (untouched May 2024 copy) and Restart, or restore the backup into a **new empty** database (`restoreDatabase.mjs`), point `MONGODB_URI` at it, Restart. Never restore over the live database. | 15 min |
| Whole switch | IONOS DNS: `@` A and `www` A back to `217.160.0.79` | 5–15 min with TTL 300 |

The old site currently shows the IONOS database error, so a DNS rollback only helps after IONOS fixes it. Otherwise, fix forward.

**When to roll back:**
- orders fail to save;
- the shop stops receiving order emails;
- more than 1% of old URLs open the wrong page;
- no SSL within 1 hour;
- `@stationbicycles.co.uk` email stops working.
