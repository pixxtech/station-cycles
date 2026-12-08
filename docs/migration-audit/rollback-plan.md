# Rollback plan

8 December 2026.

## What exists to roll back to

| Asset | Where | Status |
|---|---|---|
| Code as deployed before this phase | Git branch `rollback/pre-phase3` (`d39b5b8`); `main` is unchanged at the same commit | COMPLETED AND VERIFIED |
| Previous branch backup | `backup/pre-phase2-main` | COMPLETED AND VERIFIED |
| Production data backup | `D:\Web development\Station-Bicycles-backups\station_bicycles-2026-12-08T13-09-15-373Z`, restored into a scratch database with all counts and checksums matching | COMPLETED AND VERIFIED. Take a new one immediately before the switch. |
| Old website and data | IONOS webspace and MySQL; never modified | Kept. Note: the old site pages are currently broken (database access denied) |
| DNS before the switch | `@ A` and `www A` = `217.160.0.79` | Record it again on the day (screenshot of the IONOS DNS page) |

## Scenarios

| Situation | Action | Time |
|---|---|---|
| A staging deploy breaks staging | cPanel → Git Version Control → deploy the previous commit (or check out `rollback/pre-phase3`), then restart the staging Node app | minutes |
| The production frontend or API has a bug after the switch | Deploy the previous commit of the `production` branch from the `station-production` clone; restart the app | minutes |
| The new production API app fails | Start the old `api.` Node app again (it is stopped, not deleted, in step 4 of the plan) | minutes |
| Production data is wrong | Restore the backup into a **new, empty** database (`restoreDatabase.mjs` refuses a database that is not empty), then point `MONGODB_URI` at it and restart. Never restore over the live database. | 10–20 min |
| The whole switch must be undone | IONOS → DNS: set `@ A` and `www A` back to `217.160.0.79`. With TTL 300 this reaches most visitors in 5–15 min. Nothing else was changed in DNS, so email, `blog`, `api`, `new` and `staging-api` are unaffected. | 5–15 min |

## When to roll back (first 72 hours)

- Checkout or order saving fails, or order emails stop arriving at the shop.
- More than 1% of old URLs open the wrong page (test suite).
- SSL cannot be issued for root or www within 1 hour.
- Email for `@stationbicycles.co.uk` is affected.

## Orders placed during a rollback window

They stay in the production MongoDB database. The shop sees them in Admin → Orders and handles them by phone, since no payment is taken online.

## Important

A DNS rollback only helps if the old site works. On 8 Dec 2026 every old page showed "Access denied for user 'dbu5401793'". Until IONOS fixes that, a DNS rollback would return visitors to a broken site. In that case, the better choice is to fix forward on the new site.
