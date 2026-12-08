# Database migration report

Generated 2026-12-08. Nothing in `station_bicycles` (production data) was changed by this work.

## 1. What the new site's data comes from today

The MongoDB database `station_bicycles` was built from the CubeCart MySQL dump
`db385792817_db_1and1_com.sql` dated **May 2024**, then edited through the new admin panel.

A fresh test import of that same May-2024 dump into a throwaway database
(`station_bicycles_import_test_staging`, dropped afterwards) compared with `station_bicycles`:

| Entity | Current | Fresh import | Added | Removed | Changed | Changed fields |
|---|---|---|---|---|---|---|
| products | 1246 | 1246 | 0 | 0 | 10 | name 10 |
| categories | 135 | 135 | 0 | 0 | 7 | image 7 |
| info pages | 18 | 18 | 0 | 0 | 6 | image 6 |
| customers | 1615 | 1614 | | | | |
| admins | 6 | 9 | | | | |
| reviews | 117 | 117 | | | | |

What this shows:

- The current catalogue is the May-2024 data. **No product, price, stock or category added on the old site
  after May 2024 is in the new site.** The live IONOS site has been trading since, so the data must be
  refreshed from a new export before the switch (blocker B1).
- `station_bicycles` has **edits newer than the dump** that a plain re-import would destroy:
  - 6 info pages (Contact, About, Repairs, Cash for Bikes, Used Bicycles, Cycle Scheme) use new images
    uploaded Nov 2024 to Jan 2025 (`/images/uploads/docImages/…`).
  - 7 category images (Bells, Lights, Bikes by type, Bikes by Brand, Masks, Oil & Lube, Mirror) were changed.
  - Admin accounts were changed in the new admin (6 now against 9 in the dump).
- 10 product names in `station_bicycles` contain broken characters (for example `26â€³` instead of `26″`);
  a fresh import of the dump has them correct, so the refresh in section 3 fixes these.

Details: `compare-products.csv`, `compare-categories.csv`, `compare-documentpages.csv` in the scratch output;
re-run the tool (below) to regenerate them.

## 2. Tools (all in `backend/src/scripts/`)

| Script | What it does | Writes to |
|---|---|---|
| `backupDatabase.mjs <db> <outDir>` | EJSON dump of every collection plus `manifest.json` with counts and SHA-256 | a folder outside the repo (refuses one inside) |
| `restoreDatabase.mjs <backupDir> <targetDb>` | checks every checksum, restores only into an **empty** database, verifies counts | the target database |
| `importFromSql.js` | parses the CubeCart dump; dry run by default | only with `--apply`; refuses `station_bicycles` unless `IMPORT_ALLOW_PRODUCTION=yes-verified-backup-exists`; refuses if `IMPORT_TARGET_DB` does not match the connected database |
| `compareDatabases.mjs <currentDb> <newDb> <outDir>` | read-only comparison by CubeCart IDs | report files only |
| `createStagingCopy.mjs` | copies a database to a `*_staging` name with customer data masked | the staging database |

Tested on 2026-12-08:

- Backup of `station_bicycles` → `D:\Web development\Station-Bicycles-backups\station_bicycles-2026-12-08T13-09-15-373Z`,
  restored into a scratch database, all counts and checksums matched; scratch database dropped.
- Dry run of the May-2024 dump: 135 categories, 1246 products, 108 gallery images, 18 pages, 39 banners,
  139 reviews, 1615 customers, 10 administrators.
- Import into the throwaway test database: completed; comparison above; test database dropped.

## 3. Procedure for the final data refresh (needs the new IONOS export)

1. **Owner:** export the CubeCart database from IONOS (see section 4). Do not delete anything at IONOS.
2. Back up production data first:
   `node src/scripts/backupDatabase.mjs station_bicycles "D:\Web development\Station-Bicycles-backups"`
3. Import the new dump into a new, dated test database (never into `station_bicycles`):
   set `MONGODB_URI` to the `station_bicycles_import_YYYYMMDD_staging` database, then
   `IMPORT_TARGET_DB=station_bicycles_import_YYYYMMDD_staging node src/scripts/importFromSql.js --apply --replace-existing-data "<path to new .sql>"`
4. Compare: `node src/scripts/compareDatabases.mjs station_bicycles station_bicycles_import_YYYYMMDD_staging <outDir>`
5. Review the comparison with the owner. Keep the newer info-page and category images and admin accounts from
   section 1 (re-apply them in the admin panel or with a small scripted patch) unless the owner wants the old ones.
6. Point staging at the new import, test the shop (see `final-test-suite`), and get approval.
7. Only after approval: switch the production API to the verified database (preferred: point `MONGODB_URI` at the
   new dated database, so `station_bicycles` stays untouched as the rollback copy).

## 4. Owner action: IONOS database export (blocker B1)

1. Log in to IONOS → **Hosting** → **Databases** (MySQL).
2. Find database `db385792817` and click **phpMyAdmin**.
3. In phpMyAdmin select the database on the left → **Export** → method **Quick**, format **SQL** → **Export**.
4. Save the `.sql` file into `D:\Web development\stationbackup-latest\` (a new folder) and tell me the file name.

Nothing is deleted or changed at IONOS by an export.

## 5. Export received 8 Dec 2026 (db385792817): not the live shop database

The owner exported `db385792817` again (phpMyAdmin, 8 Dec 2026 14:44). It is **byte-for-byte the same** as the earlier copy, except the export timestamp and one WordPress cache value. Its newest record is dated 17 May 2024.

This database is not the one the live shop was using:

| | Old site's own URLs (live until 2025) | `db385792817` export |
|---|---|---|
| Highest product ID | **1984** | 1726 |
| Highest category ID | **324** | about 290 |
| Products with ID above 1726 | 78 known URLs | none |

`db385792817` holds the old CubeCart tables plus a WordPress install, frozen in May 2024. The live shop moved to another database: the site's error names user `dbu5401793`, and the owner's notes name `dbs12930163` on `db5015859814.hosting-data.io`. **That** database has the data from June 2024 onward, and it is the one that returns "Access denied".

Nothing was imported, because the file contains nothing new.
