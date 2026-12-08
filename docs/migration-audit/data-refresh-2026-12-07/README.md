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
