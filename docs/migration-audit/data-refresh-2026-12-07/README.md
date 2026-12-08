# Data refresh from the live shop database `dbs12930163` (export 7 Dec 2026)

Checked on 8 Dec 2026. Production (`station_bicycles`) was **not** changed. The export was imported only into the separate test database `station_import_20261207_staging`.

## The file

`C:\Users\HP\Downloads\dbs12930163_2026-12-07.sql.gz`, unpacked to `D:\Web development\stationbackup-latest\dbs12930163_2026-12-07.sql`.

- The gzip is intact. mysqldump reports "Dump completed on 2026-12-07 19:43:05".
- **This is the live shop's database:**
  - product numbers go up to **1991** and category numbers up to **324**, matching the old site's own URLs (1984 and 324);
  - the previous export `db385792817` stopped at 1726;
  - the newest record (a product) was added **6 June 2026**.
- Every row parsed, with no malformed rows:

| Table | Rows |
|---|---|
| Products | 878 |
| Categories | 225 |
| Info pages | 19 |
| Banners | 40 |
| Reviews | 162 (108 imported: the importer keeps only approved reviews of existing products) |
| Registered customers | 2,222 |
| Administrators | 13 |
| Old-site orders | 118 (not migrated, as before) |

## Compared with the current production data (May 2024)

| | Now (May 2024) | Latest (Jun 2026) | Added | Removed | Changed |
|---|---|---|---|---|---|
| Products | 1,246 | 878 | **197** | **565** (deleted by the shop since May 2024) | 233 (category 216, price 24, sale price 23, description 19, stock 15, name 12, image 12) |
| Categories | 135 | 225 | **92** | 2 | 97 |
| Info pages | 18 | 19 | 1 | 0 | 10 (images) |
| Customers | 1,615 | 2,221 | +606 | | |

Per-record details: `compare-products.csv`, `compare-categories.csv`, `compare-documentpages.csv` (this folder).

## Effect on old URLs (SEO)

| Old URLs | Count | Page exists with current data | Page exists after refresh |
|---|---|---|---|
| Still live on the old site in 2025 | 462 | 369 | **457** |
| Created after May 2024 | 398 | 190 | **320** |
| All addresses ever seen (2011–2025) | 1,757 | 1,329 | 963 |

- The pages Google most recently saw on the old site are almost all covered after the refresh: 457 of 462.
- The 366 fewer "all-time" pages are products the shop itself deleted. The old site already returned "not found" for them, so returning 404 matches the old site. Redirecting them to their category is possible but optional (your decision).
- 3 addresses live in 2025 exist now but not after the refresh (the shop deleted them later): `cat_106` (men's mountain bikes), `cat_185` (Viking Cycles), `prod_299` (Giant Hollywood).

## Images

| Images of the refreshed data | Result on the staging API |
|---|---|
| 197 new products | **188 load.** The other 9 are files with garbled names (`”`, `–` in the name). `fixImageFilenames.mjs` repairs these renames (checklist step), and one is in a folder whose name ends in a space |
| 19 info page images | all load |
| 178 category images | 168 load; 10 old 2011–2012 pictures missing |

The page and category images in the refreshed data (files dated Sept 2024 – Nov 2025) are the shop's own later choices. They replace the guesses made for the current data.

## What must be carried over from the current data

The 6 administrator accounts created in the new admin (including product-only staff such as "shiva"). The importer's 9 CubeCart administrators are old accounts. Store settings (`storesettings`) also carry over.

## Recommended way to use it (no overwrite)

1. **Staging first:** rebuild `station_bicycles_staging` from the test import, with customers masked and the current staging admins kept. Re-run the full test suite. You review it on new.stationbicycles.co.uk.
2. **Production (⛔ approval):** create a **new** database `station_live_20261207` from the same import, plus the 6 current admins and the store settings. Production uses it by pointing `MONGODB_URI` at it. `station_bicycles` stays untouched as the rollback copy, and it is backed up (`station_bicycles-2026-12-08T14-24-52-026Z`).
3. Rebuild the production frontend from the new database (prerender, sitemap, redirects), and re-check the 73 legacy redirects against the new categories.

## Step 1 result: staging refreshed (8 Dec 2026)

| Check | Result |
|---|---|
| Data | 878 products, 225 categories, 19 pages, 40 banners, 108 reviews |
| Customers | 2,221, all masked (0 real email/name/phone/address) |
| Admins | `armghan3071, esha, kamransb, saeedbaig, sam, shiva`. The 4 older staging-only admins are gone. Store settings kept |
| Site | 1,097 pages, sitemap 1,078 URLs, 14 active 301s (59 of the 73 legacy redirects are no longer needed because the real pages exist again) |
| Garbled image names | 72 renamed on the server, 0 skipped |
| Images | 861/862 load. The one failure was "BULK Alloy 170mm L/H Crank – Black": its path said `Bike services /`, but the file is in `Bike services/`. Fixed in staging, and it must be repeated in Step 2 |
| Order + emails | Pending/Unpaid, idempotent; 4 emails sent first attempt, all redirected to the test inbox. Test data deleted |
| Old URLs | 1,197/1,757 as expected. **560 answer 200 instead of 404**: these are pages left over from the previous build of products and categories the shop deleted. `deploy/cpanel-deploy.sh` now prunes them; this needs one staging deploy and a re-check |

For your review:
- `cat_289` now redirects to the Repair/Services page, because its old target `cat_187` is hidden in the new data and returns 404.
- 3 pages live in 2025 were deleted by the shop: `cat_106`, `cat_185`, `prod_299`.
- 78 post-May-2024 addresses are not in the June data.
- 565 deleted products return 404. Redirects to their categories are optional.
- 10 old category pictures (2011–12) are missing.
- Review author names are kept as published.
- Phone 020 8520 6988 vs 7557.
