# Current status: Station Bicycles PHP → MERN migration

8 December 2026. Branch `phase2-staging` at `2e4c60e` (pushed to GitHub). `main` is untouched at `d39b5b8`. Rollback branch: `rollback/pre-phase3` = `d39b5b8`.

Status labels: COMPLETED AND VERIFIED · COMPLETED BUT NOT VERIFIED · PENDING · BLOCKED BY EXTERNAL PROVIDER · REQUIRES MY APPROVAL

**Bottom line:**
- Staging works end to end on its own API and database.
- The website code is ready.
- The production switch is still blocked by the **old IONOS database**, which cannot be exported, so product data stops at May 2024. Everything else is either done or a short owner action.

## 1. Git

| Item | Status | Evidence |
|---|---|---|
| Work committed and pushed | COMPLETED AND VERIFIED | `git status`: clean apart from generated test results; `phase2-staging` equals `origin/phase2-staging` (`2e4c60e`) |
| `main` (production) untouched | COMPLETED AND VERIFIED | `origin/main` = `d39b5b8` |
| Rollback branch | COMPLETED AND VERIFIED | `rollback/pre-phase3` on GitHub |
| Handover note "3 commits ahead of origin" | Out of date | All of them, plus 3 newer commits, are on GitHub |

## 2. Staging environment

Details and evidence: `staging-verification.md`.

| Item | Status |
|---|---|
| DNS `staging-api` → 69.72.244.203 | COMPLETED AND VERIFIED |
| SSL on `staging-api` and `new.` | COMPLETED AND VERIFIED |
| Staging API healthy, staging mode, no source files exposed | COMPLETED AND VERIFIED |
| Staging API refuses the production database | COMPLETED AND VERIFIED (code guard; tested again today) |
| Atlas user `station_staging` has access to the staging DB only | COMPLETED BUT NOT VERIFIED: check in Atlas (one step in `staging-verification.md`) |
| Staging site calls only the staging API; CORS locked to `new.` | COMPLETED AND VERIFIED |
| noindex on the staging site | COMPLETED AND VERIFIED |
| noindex header on all staging API routes | PENDING: fixed in `2e4c60e`, which needs deploying |
| `http` → `https` on `staging-api` (and `api.`) | PENDING (you): cPanel "Force HTTPS Redirect" |
| Latest commit deployed to staging | PENDING (you): Update from Remote → Deploy HEAD Commit |
| Staging emails only to the test inbox (live) | PENDING: live test, see `staging-verification.md` |

## 3. Orders and payments

| Item | Status |
|---|---|
| No online payment; methods shown are Pay on Collection, Card Payment (arranged by the shop), Bank Transfer | COMPLETED AND VERIFIED (code and UI) |
| Orders saved as Pending / Unpaid; customers cannot mark them paid | COMPLETED AND VERIFIED (tests) |
| Staff record payment manually, with a note; who and when is logged | COMPLETED AND VERIFIED (local) |
| Duplicate-order protection | COMPLETED AND VERIFIED (local: double click and 5 parallel requests → 1 order) |
| Customer and shop emails, outbox, retries, Email Log, manual Retry | COMPLETED AND VERIFIED locally; live staging run PENDING |
| Product editors can choose categories (the empty dropdown you reported) | COMPLETED AND VERIFIED locally; live after deploy. Quick workaround: give the user Categories → Read |

## 4. Database

| Item | Status |
|---|---|
| Backup and restore tools (checksums; restore only into an empty DB) | COMPLETED AND VERIFIED |
| Comparison tool; test import of the May-2024 dump into a throwaway DB | COMPLETED AND VERIFIED |
| Latest IONOS data | **BLOCKED BY EXTERNAL PROVIDER**: the old site still shows `Access denied for user 'dbu5401793'` (checked today) |
| Production data refresh | REQUIRES MY APPROVAL, after the IONOS export |

## 5. URLs and SEO

| Item | Status |
|---|---|
| 1,757 old URLs: correct page, one-hop redirect to a relevant page, or a real 404 | COMPLETED AND VERIFIED (1,750 live; the 7 corrections are in `2e4c60e`) |
| 73 redirects: none to the homepage, no chains | COMPLETED AND VERIFIED |
| 348 old URLs not in the new site | Return 404, by design. They are mostly products deleted before May 2024; re-checked after the data refresh |
| Titles, descriptions, canonicals, sitemap, robots, structured data (BikeStore, Product/Offer, BreadcrumbList, FAQPage) | COMPLETED AND VERIFIED |
| No review or rating markup | COMPLETED AND VERIFIED: 0 pages with `aggregateRating` or `Review` |
| Product availability in search results | COMPLETED AND VERIFIED (matches data): 77 in stock, 1,123 out of stock or "not purchasable", exactly as in the May-2024 CubeCart data. It updates with the data refresh |
| Phone number consistency | REQUIRES MY APPROVAL: site and structured data say **020 8520 6988**; the stored shop settings say **020 8520 7557** |

## 6. Old site (IONOS)

| Item | Status |
|---|---|
| Old site pages | **BLOCKED BY EXTERNAL PROVIDER**: every page returns 200 with an 86-byte "Access denied" error |
| Old site static files (images) | Still served by IONOS, which helped the image check |

## 7. Hosting (HAW)

| Item | Status |
|---|---|
| Staging and production Node apps running at the same time | COMPLETED AND VERIFIED: `api.` and `staging-api` both answer |
| Idle shutdown | COMPLETED AND VERIFIED (problem found): after idle time, the first request takes 17–30 s. Fix: keep-alive cron (`remaining-work.md`) |
| Node version, memory, backups, SMTP ports, main-domain document root | PENDING: questions for HAW in `remaining-work.md` |

## 8. Images

| Item | Status |
|---|---|
| 1,205 of 1,221 product main images load on staging | COMPLETED AND VERIFIED |
| 2 images with garbled file names (Commute Ex Gents 21”, Ladies 15”) | PENDING (you): run the rename tool on staging (`remaining-work.md`). Both originals are still on IONOS (200). |
| 6 images missing everywhere except as smaller `medium/` copies (Verona, Mongoose, Peugeot, Used Specialized, Commute 19”, Commute 17”) | REQUIRES MY APPROVAL: use the smaller copy of the same photo, or a new photo |
| 8 photos of old 2011 used bikes (`bikes/HPIM00xx.JPG`; products 209, 210, 211, 212, 215, 219, 220, 225) | 3 are in the Internet Archive (approve download); 5 are lost. These bikes have very probably been sold: the owner decides whether to disable those listings |

Note: IONOS answers some missing images with a "near-spelling" redirect (for example HPIM0002 → HPIM0052). That is Apache's spelling correction pointing to a **different** photo, so it was not used.
