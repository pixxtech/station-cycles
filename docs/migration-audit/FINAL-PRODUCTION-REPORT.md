# Station Bicycles: final production migration report

8 December 2026. Branches:
- `phase2-staging` (`d2e8fb2`): code and docs;
- `production` (`cff62e6`): the same, plus the production build;
- `main` untouched (`d39b5b8`);
- rollback branch `rollback/pre-phase3`.

## Answer

**IS THE NEW MERN WEBSITE READY TO REPLACE THE OLD PHP WEBSITE? NO, not yet. One genuine blocker remains, and one decision is needed from you.**

1. **Blocker: order emails have not yet been proven on HAW.** The live staging API has no `EMAIL_REDIRECT_TO`, so it runs in "email disabled" mode and the live email test could not run. The shop depends on these emails to learn about orders.
   - Fix (2 minutes, you): cPanel → **Setup Node.js App** → the staging app → **Environment variables** → add `EMAIL_REDIRECT_TO` = your test inbox → **Save** → **Restart**.
   - Then I re-run the live order test, about 5 minutes. When it passes, the answer becomes **YES**.
2. **Decision (not a technical blocker): launch on the May-2024 catalogue.** IONOS still returns "Access denied" (checked again today), so no newer export exists.
   - **Missing** from the new site:
     - products added after May 2024;
     - price and stock changes since then;
     - customer accounts registered since then;
     - orders placed on the old site since then.
   - **Not missing:**
     - all 1,246 products, 135 categories, 18 pages and 117 reviews from May 2024;
     - 1,615 customer accounts;
     - the page and category image updates made in the new admin.
   - **Safe to proceed?** Yes, if you accept that. Nothing is invented, and the old database stays at IONOS untouched, so a later export can still be imported and compared. The old site has been showing an error page instead of products, so every day of delay costs search visibility.
   - Tell me "launch with May-2024 data", or wait for IONOS.

Everything else is ready.

## 1. Completed tasks (verified)

| Area | Result | Evidence |
|---|---|---|
| Staging site and API | live, isolated, SSL, noindex, no source exposed | `staging-verification.md` |
| Live staging order flow | order saved Pending/Unpaid, "Paid" from the customer ignored, double submit gives 1 order, payment recording needs a note, stored only in the staging DB | `staging-verification.md`, "Live order test" |
| Old URLs | 1,750 of 1,757 correct on staging; the other 7 corrections are in the build | `test-results/final-url-mapping.csv` |
| Redirects | 73 × 301, one hop each, none to the homepage; unknown URLs return a real 404 | test suite |
| Images | 1,205 of 1,221 product images load | `image-recovery-report.md` |
| Production frontend build | calls only `api.stationbicycles.co.uk`; 0 references to staging; GTM `GTM-W3N8K7T`, Ads `AW-1027098777` + sale label, Meta Pixel `881807249456041`; 1,411 prerendered pages; sitemap 1,393 URLs | `production` branch |
| SEO parity | titles, descriptions, canonicals and H1 **identical** to the verified staging build on all 1,395 pages; staging matched the old site's archived titles and descriptions | `metadata-comparison.csv` |
| Ownership verifications | Google Search Console files `google874ea464b6cf0578.html` and `googlea0132ddfca78e9ef.html` and the meta tag, Facebook domain verification and Pinterest verification are all in the production build, as on the old site | `production` branch |
| Production MongoDB backup | `D:\Web development\Station-Bicycles-backups\station_bicycles-2026-12-08T14-24-52-026Z` (8.6 MB, SHA-256 per collection) | manifest.json |
| Deploy safety | the production deploy refuses a staging build, refuses an API folder inside a web root, and needs a config file | `deploy/cpanel-deploy.sh` |
| Tests | backend 40 of 40; full URL and image suite | `test-results/` |

## 2. Remaining blockers

Only the email proof above. Items you must do during the migration are listed in section 8; they are steps, not blockers.

Non-blocking items to decide after launch, all logged in `remaining-work.md`:
- 16 missing product photos;
- phone number 020 8520 6988 vs 7557 in the stored shop settings;
- the Gift Certificates link;
- content wording.

## 3. Production hosting

| Item | Value |
|---|---|
| Server | HAW, cPanel account `leabridg`, IP **69.72.244.203** (`new`, `api`, `blog` and `staging-api` all use it). Confirm in cPanel → right sidebar **General Information → Shared IP Address**. |
| Frontend directory | the document root cPanel creates when you add `stationbicycles.co.uk` (normally `/home/leabridg/stationbicycles.co.uk`) |
| API directory | `/home/leabridg/station-api-app` (outside every web root) |
| Deploy | a second cPanel Git clone named `station-production`, branch `production`; config file `~/station-production-deploy.conf` |
| Canonical host | **https://www.stationbicycles.co.uk** (the old site's indexed host). `stationbicycles.co.uk` → 301 → www; http → 301 → https. Both are already in the production `.htaccess`. |
| SSL | AutoSSL (Let's Encrypt) for root and www, run immediately after DNS points to HAW |
| Keep-alive | cron every 5 min on `/api/health`. Idle Node apps measured 17–30 s on the first request. |

## 4. Production database

| Item | Status |
|---|---|
| Database | keep **`station_bicycles`**: the May-2024 data plus admin edits. 0 orders, 0 bookings, 0 messages, 6 admins. Backed up today. |
| Latest IONOS data | unavailable (IONOS access denied). Nothing imported, nothing invented. |
| Database user | **to create (you):** `station_production` with readWrite on `station_bicycles` only |
| Optional data fix (needs your approval) | 10 product names contain broken characters (e.g. `26â€³`). A fresh import of the dump has them correct, so I can patch just these 10 names after a backup. |

## 5. Production API

| Item | Status |
|---|---|
| Current `api.stationbicycles.co.uk` | runs **old code** (before order emails and environment guards), and serves its source files (`/src/server.js` 200). It must be replaced at launch. |
| New production API | code ready (same as the tested staging API); environment template `deploy/production.env.example` |
| Replacement method | cPanel → Setup Node.js App → **edit** the existing api app: Application root → `station-api-app`, environment variables from the template → Restart. To undo: set the root back. The old files are moved out of the web root, not deleted. |

## 6. SEO preservation

| Item | Status |
|---|---|
| Domain, www host, URL paths (`cat_N`, `prod_N`, `info_N`, `index.php?_a=`) | preserved; same addresses |
| Titles, descriptions, canonicals, H1 | identical to the old site (archived comparison) |
| Structured data | BikeStore (address, hours, phone), Product/Offer with real availability, BreadcrumbList, FAQPage. No review or rating markup. |
| Images | `/images/uploads/…` addresses keep working (301 to the API host, which serves the same files) |
| Sitemap / robots | 1,393 URLs at `https://www.stationbicycles.co.uk/sitemap.xml`; robots allows all crawlers, including AI crawlers |
| Search Console | ownership files and meta carried over; property, ownership and verification are untouched |
| Tracking | the same GTM, Ads and Pixel IDs, active only on www and root, after cookie consent. The Ads sale conversion fires on a placed order with its value. |
| Reviews | stay on the Google Business Profile; unaffected |

## 7. DNS changes required (on approval only)

At IONOS → Domains & SSL → stationbicycles.co.uk → DNS:

| Record | Now | Change to |
|---|---|---|
| `@` A | 217.160.0.79 | **69.72.244.203** |
| `www` A | 217.160.0.79 | **69.72.244.203** |

Nothing else changes:
- MX, SPF, DKIM, `_dmarc` and `autodiscover`;
- `ftp`, `blog`, `api`, `new` and `staging-api`;
- nameservers.

No Google verification TXT record exists (verification uses files and a meta tag, carried over). 24–48 h before, lower the TTL of `@` and `www` to 300.

## 8. Exact deployment steps

Steps 1–6 are preparation and do not affect the live site. Steps 7 and 10 need your explicit approval.

1. **Email proof** (blocker): add `EMAIL_REDIRECT_TO` on staging and restart (section "Answer"). I re-test.
2. **Backups (you):**
   - IONOS → Hosting → **Webspace** → select all → **Download** (or WinSCP over SFTP) into `D:\Web development\ionos-webspace-backup\`;
   - IONOS DNS page → screenshot;
   - HAW cPanel → **Backup** → **Download a Full Account Backup**.
   - The MongoDB backup is done (I take another one just before step 10).
3. **Atlas (you):**
   - Security → Database Access → **Add New Database User** → `station_production`, Autogenerate Password (copy it), Specific Privileges → `readWrite` @ `station_bicycles` → Add User;
   - Network Access: allow `69.72.244.203` only.
4. **Main domain on HAW (you):**
   - cPanel → **Domains** → **Create A New Domain** → `stationbicycles.co.uk`, untick "Share document root" → Submit. Note the document root shown.
   - cPanel → **File Manager** → home folder → new file `station-production-deploy.conf` containing:
     ```
     FRONTEND_PATH=/home/leabridg/stationbicycles.co.uk
     BACKEND_PATH=/home/leabridg/station-api-app
     ```
     Use the document root from the previous step if it differs.
5. **Production code onto the server (you), no live effect:**
   - cPanel → **Git Version Control** → **Create** → Clone URL `https://github.com/pixxtech/station-cycles.git`, Repository Path `repositories/station-production`, then **Manage** → Checked-Out Branch `production` → **Pull or Deploy** → **Deploy HEAD Commit**.
   - This fills the new domain folder and `station-api-app`.
   - Copy the images: File Manager → `/home/leabridg/staging-api-app/public` → **Copy** to `/home/leabridg/station-api-app/public`.
6. **Test before DNS (me + you):** I test the new domain folder and API through a hosts-file override on one PC (`deployment-instructions.md` §3.2 step 6):
   - all 1,757 URLs and all images;
   - one order to the shop inbox, deleted afterwards.
7. **⛔ Approval: replace the production API.** cPanel → Setup Node.js App → the `api.stationbicycles.co.uk` app → **Edit**:
   - Application root `station-api-app`;
   - environment variables from `deploy/production.env.example` (new `JWT_SECRET`, `station_production` URI, no `EMAIL_REDIRECT_TO`);
   - **Run NPM Install** → **Restart**.
   - Then File Manager → `/home/leabridg/api.stationbicycles.co.uk` → move `src`, `package.json`, `package-lock.json`, `loader.cjs`, `node_modules`, `tmp` into a new folder `/home/leabridg/api-old-backup/`. **Keep `.htaccess` and `public`.**
   - Domains → `api.` → Force HTTPS Redirect on.
   - Cron (every 5 min): `/usr/bin/curl -fsS -o /dev/null https://api.stationbicycles.co.uk/api/health`.
   - I re-run the security checks (source must return 404).
8. Lower the TTL of `@` and `www` to 300 at IONOS (24–48 h before).
9. Final MongoDB backup (me).
10. **⛔ Approval: DNS switch.** Change only `@ A` and `www A` to 69.72.244.203 (section 7).
11. **SSL (you):** cPanel → **SSL/TLS Status** → tick `stationbicycles.co.uk` and `www` → **Run AutoSSL**. Check `https://www.stationbicycles.co.uk` shows the padlock.
12. **Verify live (me):** test suite with `--expect production`; root → www; http → https; one real order to the shop inbox; Tag Assistant and Pixel Helper.
13. **Search Console (you):** same property → Sitemaps → submit `https://www.stationbicycles.co.uk/sitemap.xml` → URL Inspection → Request indexing for the home page and the top 10 pages. Do not remove properties or change ownership. Bing Webmaster Tools → Import from Search Console.
14. **Keep IONOS** hosting, files and database for at least 30 days. After 7 stable days, set the TTL back to 3600.

## 9. Rollback

Full details: `rollback-plan.md`.

| Problem | Undo |
|---|---|
| New production API fails | Setup Node.js App → api app → Application root back to `api.stationbicycles.co.uk`, move the files back from `api-old-backup`, Restart (minutes) |
| Bad production data | restore the backup into a **new empty** database (`restoreDatabase.mjs`), point `MONGODB_URI` at it, Restart |
| Whole switch | IONOS DNS: `@ A` and `www A` back to 217.160.0.79. With TTL 300, 5–15 min. Email and every other record are unaffected. |

Caveat: the old site currently shows the IONOS database error, so a DNS rollback returns visitors to a broken site until IONOS fixes it. Fixing forward on the new site will usually be the better choice.
