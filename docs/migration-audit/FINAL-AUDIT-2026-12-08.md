# Final migration audit: 8 December 2026

Every item below was checked on 8 Dec 2026, unless it is marked as not verifiable. No production system was changed: not the production database, the production API, the main-domain DNS, `main`, or the rollback database.

Status labels: **COMPLETED AND VERIFIED** · **COMPLETED BUT NOT VERIFIED** · **PENDING** · **BLOCKED BY EXTERNAL PROVIDER** · **REQUIRES MY APPROVAL**

> **Urgent finding:** the old live site `https://www.stationbicycles.co.uk` serves only a database error. The whole page is "Access denied for user … (using password: YES)" (86 bytes). This is the IONOS MySQL login failing, so customers currently see no shop at all. Two consequences:
> - a DNS rollback to IONOS gives back a broken site until IONOS fixes that database login;
> - a delay to the switch costs more than usual.

> **Correction to the brief:** `db385792817_db_1and1_com.sql` is **not** the latest export. It is identical to the May 2024 data. The live shop database is `dbs12930163`, and the June 2026 data used for staging comes from `dbs12930163_2026-12-07.sql.gz` (see `database-migration-report.md` §5).

---

## 1. Confirmed completed

| Item | Status | Evidence |
|---|---|---|
| June 2026 data in staging | COMPLETED AND VERIFIED | `station_bicycles_staging`: 878 products, 225 categories, 19 pages, 40 banners, 108 reviews |
| Customer masking in staging | COMPLETED AND VERIFIED | 2,221 customers. Checked: 0 with a real email, name, phone or address |
| Staging admins | COMPLETED AND VERIFIED | Exactly `armghan3071, esha, kamransb, saeedbaig, sam, shiva`. Shop settings kept (1 record) |
| Product-only staff can pick categories | COMPLETED AND VERIFIED | Live staging API, products-only account: category list 200 (225 categories); creating a category 403 |
| Staging order flow | COMPLETED AND VERIFIED | Order created Pending/Unpaid. A repeat submission returned the same order. Recording payment: refused without a note, accepted with one. Admin API without login: 401. Saved only in the staging DB |
| Staging emails | COMPLETED AND VERIFIED | Order (customer and shop), contact and booking emails: all sent on the first attempt, all redirected to the test inbox |
| Test data removed | COMPLETED AND VERIFIED | Test order, contact, booking, 4 outbox entries and the temporary admin all deleted ¹ |
| Images (staging) | COMPLETED AND VERIFIED | 861 of 862 product, category and page images loaded. The one failure (a folder name ending in a space) is fixed in staging and loads now |
| Garbled image filenames | COMPLETED AND VERIFIED | You ran the rename on the server: 72 renamed, 0 skipped |
| Staging security and isolation | COMPLETED AND VERIFIED | Security (13 checks), isolation (6) and SEO (3) checks all pass. Staging is `noindex`. Tracking is off on staging |
| Staging website and API online | COMPLETED AND VERIFIED | `new.` 200; `staging-api` `/api/health` online; `sitemap.xml` and `robots.txt` 200 |
| DNS for the new hosts | COMPLETED AND VERIFIED | `new`, `api`, `staging-api` (and `blog`) → `69.72.244.203` |
| Email DNS untouched | COMPLETED AND VERIFIED | MX `mx00`/`mx01.ionos.co.uk`; SPF; DKIM `s1`/`s2-ionos`; `_dmarc`; `autodiscover` → IONOS; nameservers `ns1078.ui-dns.*` |
| SSL on the new hosts | COMPLETED AND VERIFIED | `new.` and `api.` Let's Encrypt, expires 7 Mar 2027; `staging-api.` expires 8 Mar 2027 |
| Production DB backup | COMPLETED AND VERIFIED | `Station-Bicycles-backups\station_bicycles-2026-12-08T14-24-52-026Z` (with checksums); staging backup also kept |
| `main` untouched | COMPLETED AND VERIFIED | `main` = `origin/main` = `d39b5b8f`; rollback branch `rollback/pre-phase3` at the same commit |
| Search Console verification kept | COMPLETED AND VERIFIED | Both `google*.html` files and the meta tag are in the build, and `.htaccess` lets them through |
| Tracking IDs | COMPLETED AND VERIFIED | GTM `GTM-W3N8K7T`, Ads and Pixel configured for the production build only, after consent (`tracking-inventory.md`) |

¹ The cleanup filter also matched the masked customer accounts, because they also end in `@staging.invalid`. They were re-created at once from the import, with the same masking (2,221 back, 0 unmasked). No real customer data was involved.

## 2. Still remaining

| # | Item | Status |
|---|---|---|
| 1 | **Staging: deploy the deploy-script fix.** 560 pages of products and categories the shop deleted still answer 200 on staging, because each deploy copied the new build over the old one without removing old pages. `deploy/cpanel-deploy.sh` now removes `cat_N`/`prod_N`/`info_N` pages that are not in the new build. It needs one staging deploy (you), then I re-check only those 560 URLs. **Without this fix the same leftover pages would also have stayed on the production site.** | PENDING (your deploy click) |
| 2 | Production data (Step 2): new database `station_live_20261207` from the June 2026 import, plus the 6 admins and the shop settings. Plus the one image-path fix (crank, see §3). `station_bicycles` stays untouched as the rollback copy | REQUIRES MY APPROVAL |
| 3 | Production build (Step 3): branch `production` (`aa190c71`) still holds the **May 2024** build and lacks the refresh commits. It must be merged from `phase2-staging` and rebuilt from the new database (pages, sitemap, redirects) | REQUIRES MY APPROVAL (after Step 2) |
| 4 | Prepare the production server: the main domain added in cPanel, `~/station-production-deploy.conf`, the `station-production` Git clone, the images copied to `station-api-app/public` | PENDING (you; cannot be checked from here) |
| 5 | Replace the production API: app root `station-api-app`, production env variables, new `JWT_SECRET`, real SMTP, no `EMAIL_REDIRECT_TO` | REQUIRES MY APPROVAL |
| 6 | Production test before DNS (hosts-file test, full suite with `--expect production`, one real order) | PENDING (after 4–5) |
| 7 | DNS switch of `@` and `www` A, then AutoSSL | REQUIRES MY APPROVAL |
| 8 | Owner decisions: phone number 6988 vs 7557; redirects for deleted products (optional); the 3 live-2025 pages that the shop itself deleted | PENDING (you) |

## 3. Production migration readiness

| Area | State | Status |
|---|---|---|
| Production database and backup | `station_bicycles` = May 2024 data, backed up. The June 2026 data exists only in the import DB and staging. Step 2 creates a **new** database for it | Backup: COMPLETED AND VERIFIED. New data: REQUIRES MY APPROVAL |
| Production API configuration | `api.stationbicycles.co.uk` is online (`/api/health`), but it is the **old app**. Its variables cannot be seen from here. The template is ready (`deploy/production.env.example`). The API refuses to start in production if `EMAIL_REDIRECT_TO` is set, or if it points at a `_staging` DB | REQUIRES MY APPROVAL |
| Production frontend build and deployment | The deploy script and guards are ready: wrong-API build refused, API folder never inside a web root, production config file required, and now stale pages are pruned. The production build itself is out of date (May 2024 data) | PENDING (Step 3) |
| Images and paths | 861/862 on staging, and the 1 is now fixed. The same path fix (`Bike services /` → `Bike services/` for "BULK Alloy 170mm L/H Crank – Black") must be applied in Step 2. 10 old 2011–12 category pictures are missing (placeholder shown). The production API needs the images folder copied (checklist A11) | COMPLETED AND VERIFIED on staging; production PENDING |
| SEO: metadata, sitemap, canonicals, redirects | Staging: 1,097 pages, sitemap 1,078 URLs, 14 active 301s. Canonicals point to `https://www.stationbicycles.co.uk`. Of the old pages live in 2025, 457 of 462 are covered. Leftover pages need fix #1 | COMPLETED AND VERIFIED on staging, except the leftover 200s (PENDING) |
| Admin login and permissions | 6 admins on staging. Category fix verified live. Failed-login limiter separated from successful logins | COMPLETED AND VERIFIED on staging |
| Product/category/page data | June 2026 data verified on staging | COMPLETED AND VERIFIED on staging; production REQUIRES MY APPROVAL |
| Orders and email delivery | Verified on staging, redirected. Production SMTP and real delivery to `info@` are not yet tested | Staging COMPLETED AND VERIFIED; production PENDING (§C of the checklist) |
| SSL and domain | The main domain still has the IONOS Sectigo wildcard (expires 20 Jan 2027), served from IONOS. HAW will issue its own certificate after the switch (AutoSSL). There is a short window of possible certificate warnings | PENDING (step 15) |
| Search Console and analytics | Verification files and meta present. No GA4 property exists (none invented). The new site counts Ads "sales" only on real orders. The old site counted every page view | COMPLETED AND VERIFIED (code). Sitemap submission after the switch: PENDING |
| DNS now | `@` and `www` → `217.160.0.79` (IONOS), TTL 3600. All other records as listed in §1 | COMPLETED AND VERIFIED. Switch: REQUIRES MY APPROVAL |

## 4. Exact final migration steps

The detailed screens are in `PRODUCTION-CHECKLIST.md`. The order:

1. **You:** deploy `phase2-staging` to staging (cPanel → Git Version Control → the staging repo → Manage → Pull or Deploy → **Update from Remote** → **Deploy HEAD Commit**). **Me:** re-check the 560 URLs. Then you review `new.stationbicycles.co.uk`.
2. **You:** decide the phone number, plus any optional redirects for deleted products.
3. ⛔ **Step 2 (me):** create `station_live_20261207` from the June import, plus the 6 admins, the settings and the crank image fix. Verify counts and masking-free real data. **You:** create the Atlas user `station_production` with `readWrite` on **`station_live_20261207`**.
4. ⛔ **Step 3 (me):** merge into `production`, build against `https://api.stationbicycles.co.uk`, prerender from the new database, check redirects, push `production` (not `main`).
5. **You:** checklist A2–A4 (IONOS webspace backup, DNS screenshot, HAW full backup), then A7–A11 (main domain in cPanel, deploy conf, production Git clone → Deploy, copy images). The live site is not affected, because DNS still points to IONOS.
6. ⛔ **Replace the production API** (checklist B): `MONGODB_URI` → `station_live_20261207`, new `JWT_SECRET`, real SMTP, `SHOP_NOTIFY_EMAIL`, no `EMAIL_REDIRECT_TO`. Old app files are moved to `api-old-backup`, not deleted.
7. **Test before DNS** (checklist C): hosts-file override → full suite `--expect production` → one real order (shop and customer email arrive, Unpaid) → delete it.
8. **24 h before:** IONOS → `@` and `www` A TTL → 300 (values unchanged).
9. ⛔ **Switch:** IONOS DNS `@` A and `www` A `217.160.0.79` → `69.72.244.203`. Nothing else.
10. **Straight away:** cPanel → SSL/TLS Status → Run AutoSSL for `stationbicycles.co.uk` and `www`.
11. **Me:** live checks: HTTPS, root→www 301, full suite, tags once per page after consent, email to `info@` still arriving.
12. **You:** Search Console → submit `https://www.stationbicycles.co.uk/sitemap.xml`; request indexing of the top pages. No ownership change, no Change of Address.
13. Monitor on days 1, 3, 7, 14, 28. TTL back to 3600 after 7 stable days. Keep IONOS for at least 30 days.

## 5. Rollback plan

| Problem | Exactly what to do | Time |
|---|---|---|
| Whole site | IONOS → Domains & SSL → `stationbicycles.co.uk` → DNS → `@` A and `www` A back to `217.160.0.79`. Nothing else changes, because email DNS was never touched | 5–15 min with TTL 300 |
| **Caveat** | The IONOS site currently shows only a database error. Rolling back helps only once IONOS fixes its MySQL login. Until then, rollback means "back to a broken site", so fixing forward on HAW is usually better | — |
| Production API | Setup Node.js App → api app → Stop → Edit → root back to `api.stationbicycles.co.uk` → move the files back from `api-old-backup` → Start | 5 min |
| Data | Point `MONGODB_URI` back to `station_bicycles` (untouched May 2024 copy) and Restart; or restore a backup into a **new** empty DB with `restoreDatabase.mjs`. Never restore over a live DB | 5–15 min |
| Frontend | Redeploy an earlier `production` commit from the cPanel Git screen | 5 min |

Roll back if orders fail to save, the shop stops getting order emails, more than 1% of old URLs open the wrong page, there is no SSL within 1 hour, or `@stationbicycles.co.uk` email stops working.

## What needs your approval before switching

1. **Step 2:** create the production database `station_live_20261207` from the June 2026 data (6 admins, settings, crank image fix). `station_bicycles` stays as the rollback copy.
2. **Step 3:** merge into `production`, rebuild the production frontend from that data, push `production`.
3. **Replace the production API** app (`api.stationbicycles.co.uk`) with the new code and production settings.
4. **The DNS switch** of `@` and `www` A records to `69.72.244.203` (after the hosts-file test passes).

Nothing goes to `main` in any of these steps.
