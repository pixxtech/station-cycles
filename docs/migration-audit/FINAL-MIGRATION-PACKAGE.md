# Station Bicycles: PHP to MERN migration, final package

8 December 2026. Branch `phase2-staging`. Rollback branch `rollback/pre-phase3` = `d39b5b8`, the version deployed on staging before this work.

**Verdict: NOT ready to switch the live domain yet.** The code is ready and tested. The switch is blocked by:
- the IONOS data export;
- missing original images;
- HAW confirmations.

Nothing was done to the live domain, `www`, `api.stationbicycles.co.uk`, the old PHP site, IONOS, production MongoDB, or Google Ads/Meta.

**Urgent, unchanged:** checked again today, every page of www.stationbicycles.co.uk shows "Access denied for user 'dbu5401793'…" with HTTP 200. Google sees empty pages until IONOS fixes its database, or the new site goes live.

## The 14 package items

| # | Item | Where | Status |
|---|---|---|---|
| 1 | Readiness report | this file + `final-readiness-report.md` | done |
| 2 | SEO comparison | `metadata-comparison.csv`, `phase2-report.md`, final-readiness 1 and 2 | done: titles, descriptions, canonicals unchanged; the staging rebuild changed 0 meta tags |
| 3 | URL mapping CSV (every old URL, destination, status, result) | `test-results/final-url-mapping.csv` (written by the test suite) | done for current staging; re-run after deploy |
| 4 | Image recovery report | `image-recovery-report.md`, `image-recovery-list.csv` | done; needs your files or approval |
| 5 | Database report | `database-migration-report.md` | tooling done and tested; blocked on the IONOS export |
| 6 | DNS before/after | section 6 below | done |
| 7 | Hosting configuration | `staging-isolation-setup.md`, `deployment-instructions.md`, final-readiness 4.3 | done; HAW questions open |
| 8 | Security | section 8 below | done, except `api.` exposure (needs approval) |
| 9 | Functionality comparison | section 9 below | done |
| 10 | Performance | final-readiness 5.7 | lab: CLS 0, LCP 0.46–0.89 s. PageSpeed API quota was used up again today (HTTP 429); field data comes from Search Console 28 days after launch |
| 11 | Email report | `email-notifications-report.md` | done and tested locally; live staging test waits for the staging API |
| 12 | Deployment instructions | `deployment-instructions.md` | done |
| 13 | Rollback plan | `deployment-instructions.md` section 4 | done |
| 14 | Your action list | section 14 below | — |

## 3. Test suite results (today, against the current staging)

`backend/src/scripts/finalTestSuite.mjs`, read-only. Run against `new.stationbicycles.co.uk`, which still runs the **previous** deploy and the shared `api.` API:

| Group | Pass | Fail | Why it fails |
|---|---|---|---|
| Old URLs (1,757) | 1,750 | 7 | the 7 redirect corrections in this branch are not deployed yet |
| Product images (1,221) | 1,203 | 18 | 2 were a test bug (fixed); 16 are real gaps, see the image report |
| Redirects: no chains, none to the homepage | all | 0 | |
| Site security (`.git`, `.htaccess`, `.env`, `.cpanel.yml`) | 4 | 0 | |
| API security | 2 | 7 | `api.` serves its source code (section 8) |
| Staging isolation | 3 | 3 | the current staging still calls `api.`; fixed once the staging API is running |
| SEO (sitemap, 404, canonical), SSL, http→https | all | 0 | |

All expected failures go away after the staging API setup and deploy, except the image gaps and `api.` exposure.

## 6. DNS: before and after

Only rows marked **YES** change, and only on switch day with your approval. Nameservers stay at IONOS.

| Name | Type | Before (now) | After the switch | Change |
|---|---|---|---|---|
| @ | A | 217.160.0.79 (IONOS) | 69.72.244.203 (HAW, to be confirmed by HAW) | **YES** |
| www | A | 217.160.0.79 (IONOS) | 69.72.244.203 | **YES** |
| staging-api | A | 69.72.244.203 (present; valid SSL; staging API running) | unchanged | no |
| new | A | 69.72.244.203 | unchanged | no |
| api | A | 69.72.244.203 | unchanged | no |
| blog | A | 69.72.244.203 | unchanged | no |
| ftp | A | 217.160.223.215 | unchanged (access to the old hosting) | no |
| @ | MX | mx00/mx01.ionos.co.uk | unchanged | no |
| @ | TXT | `v=spf1 include:_spf-eu.ionos.com ~all` | unchanged (add HAW only if the API's SMTP host is HAW's) | no |
| s1/s2-ionos._domainkey, _dmarc, autodiscover | CNAME | IONOS | unchanged | no |

24–48 h before the switch, lower the TTL of `@` and `www` to 300 s.

## 8. Security

| Item | Status |
|---|---|
| React Router advisory (open redirect, ReDoS) | **fixed**: v7.18.7, `npm audit` 0 vulnerabilities, all routes re-tested |
| Staging API code outside the web root | **done** (`/home/leabridg/staging-api-app`); the deploy script refuses an API folder inside a web root |
| `api.stationbicycles.co.uk` serves `/src/*.js`, `package.json`, `loader.cjs`, `node_modules/*` (no secrets; `.env` is 403) | **open**: fixing it changes `api.`, which you have not approved. Plan: `deployment-instructions.md` 3.1 |
| Staging cannot touch production data | `APP_ENV=staging` refuses any database not ending `_staging`; production refuses `_staging` and refuses email redirection |
| Staging emails | all go to `EMAIL_REDIRECT_TO`; the subject is marked `[STAGING for …]` |
| Staging tracking | dry-run; the test suite checks for live IDs in the staging build |
| Orders | stored as **Unpaid / Pending**; customers cannot set "Paid"; staff record payment with a note (who and when is logged) |
| Abuse limits | checkout 20 per 15 min; contact and booking 10 per 15 min; login rate-limited |
| Secrets | none in git history or frontend bundles (re-checked on the new build) |
| Database import | refuses the production database unless explicitly confirmed after a backup |

## 9. Functionality: old site vs new site

| Feature | Old CubeCart | New site | Status |
|---|---|---|---|
| Catalogue, categories, product pages, search, basket | yes | yes, same URLs | ✅ |
| Online payment | PayPal | **not offered, by your decision**: orders are Unpaid / Pending; the shop arranges payment (Pay on Collection, Card arranged by the shop, Bank Transfer) | ✅ as decided |
| Order email to shop and customer | yes | yes, with your approved wording; duplicate-proof, retried automatically, logged in Admin → Email Log with a manual Retry | ✅ (staging-tested locally) |
| Contact and service-booking emails | contact only | both | ✅ |
| Double-submitted orders | possible | one order per checkout (idempotency key) | ✅ |
| Customer accounts, reviews (117), info pages, sale items | yes | yes | ✅ |
| Gift vouchers | yes | **no**; the sidebar "Gift Certificates" link shows an empty search | ⚠️ your decision |
| Admin: products, categories, orders, pages, banners, customers | yes | yes, plus payment recording and email log | ✅ |

## 14. Final checklist

### A. READY (done and verified)

1. Order, contact and booking emails: queue, duplicate protection, retries (1 m, 5 m, 15 m, 1 h, 4 h), admin log and manual retry. 38 unit tests and 35 end-to-end checks pass.
2. Approved customer wording; "no payment taken online" in emails, checkout and the success page. No payment gateway.
3. Idempotent checkout: a double click creates one order (tested in the browser and with 5 parallel requests).
4. Staging isolation in code: `APP_ENV` guard, email redirect, noindex and `Disallow: /` on the staging API, staging build calls only `staging-api`.
5. Staging database `station_bicycles_staging` with customer data masked (1,614 customers, 9 admins).
6. React Router security upgrade.
7. Redirects: 73, each to the closest relevant page, one hop, none to the homepage; 2 with no fitting page now return 404. Footer link to the missing page removed.
8. Database tooling: backup (tested and restore-verified), compare, guarded import (tested into a throwaway database, then removed).
9. Production-aware deploy script with guards (tested).
10. Final test suite (tested against current staging).
11. Image report: all 24 referenced missing images located in the Internet Archive; rename tool for 72 mangled names (dry-run tested).
12. DNS plan: 2 records change. The `staging-api` record exists and has valid SSL.

### B. BLOCKED (waiting on something outside the code)

| # | Blocker | Needs | Instructions |
|---|---|---|---|
| B1 | Latest product data: the current data is from May 2024 | IONOS fixes database access, then you export it | `database-migration-report.md` section 4 |
| B2 | ~~Staging API not running~~ **Done 8 Dec**: `staging-api` is online in staging mode (`robots.txt` = `Disallow: /`, no source files served, CORS allows only `new.`) | — | — |
| B3 | 16 product images missing or misnamed | IONOS `images/uploads` folder (SFTP), or your approval for Internet Archive copies | `image-recovery-report.md` |
| B4 | HAW confirmations: root/www SSL timing, document root for the main domain, IP, backups, Node limits, SMTP ports | HAW support | final-readiness 4.3 |
| B5 | Atlas: cluster tier and backups, network access list | you, in the Atlas console | final-readiness 4.3 |
| B6 | Live staging email test (real SMTP to the test inbox) | you: place a test order on staging and confirm the email arrives at the test inbox | `deployment-instructions.md` 2, step 6 |

### C. REQUIRES YOUR APPROVAL

1. **Deploy the latest `phase2-staging` commit to staging.** It contains the admin category fix, the redirect corrections and the noindex fix. This changes only `new.stationbicycles.co.uk` and the staging API app.
2. **Download the 24 Internet Archive images** (about 5.9 MB from web.archive.org), only if IONOS does not have the originals.
3. **Rename the 72 mangled image files** on the staging copy, and later on production.
4. **Fix the `api.` source-code exposure** by moving production to a new Node app outside the web root. This changes `api.stationbicycles.co.uk`.
5. **Data refresh:** import the new IONOS export into a new dated database, and keep the newer page and category images listed in the database report.
6. **Phone number:** stored shop settings say `020 8520 7557`; the site and Google Business Profile say `020 8520 6988`. Which is correct?
7. **Gift vouchers:** remove the sidebar link, or add vouchers.
8. **Content conflicts** from Phase 2 (delivery wording, second WhatsApp number, 90% vs 99%, service prices, "Arch 1"), and the FAQ wording.
9. **Google review link:** confirm `https://goo.gl/maps/r1MeaehDUwz` is your profile's current "Ask for reviews" link. No reviews will be written or marked up as your own.
10. **Search Console:** add a Domain property (DNS TXT record) only if one does not exist.
11. **Production deploy and the DNS switch** (`@` and `www` only), after everything above. Not before you say so.
