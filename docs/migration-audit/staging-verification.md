# Staging verification

Checked on 8 December 2026 against the real deployment, not localhost. All checks were read-only, except the staging order test in section 5.

Status labels: COMPLETED AND VERIFIED · COMPLETED BUT NOT VERIFIED · PENDING · BLOCKED BY EXTERNAL PROVIDER · REQUIRES MY APPROVAL

**What is deployed now:** `new.stationbicycles.co.uk` serves bundle `assets/index-DDl-B86Z.js`, built from commit `721552d`. The newer commit `2e4c60e` on `phase2-staging` is **not deployed yet**. It fixes 8 of the failures below. See "Next step for you" at the end.

## Results

| # | Check | Status | Evidence |
|---|---|---|---|
| 1 | `staging-api.stationbicycles.co.uk` resolves | COMPLETED AND VERIFIED | Resolves to `69.72.244.203` (checked against Google DNS 8.8.8.8). |
| 2 | SSL certificate | COMPLETED AND VERIFIED | Let's Encrypt, valid 8 Dec 2026 – 8 Mar 2027. The certificate covers `staging-api.stationbicycles.co.uk`, and curl reports it as valid. |
| 2b | `http://` redirects to `https://` on the staging API | **PENDING (you)** | `http://staging-api…/api/health` returns **200** with no redirect. Same on `http://api.stationbicycles.co.uk`. Fix in cPanel → Domains → `staging-api.stationbicycles.co.uk` → **Force HTTPS Redirect** = On. The `new.` site already redirects (301). |
| 3 | `/api/health` | COMPLETED AND VERIFIED | `200 {"status":"online","service":"Station Bicycles MERN API"}`. After the app has been idle, the first request takes 17–30 s, and once it failed to connect within 30 s. That is the host's idle shutdown (see 9). |
| 4 | Staging API uses `station_bicycles_staging` | COMPLETED AND VERIFIED (by code guard) | The API returns `robots.txt` = `Disallow: /`, which happens only when `APP_ENV=staging`. With `APP_ENV=staging` the API refuses to start unless the database name ends in `_staging` (`backend/src/config/appEnv.js`, called in `server.js`). The test order in section 5 also checks this directly. |
| 5 | Staging API logs in as `station_staging` with access to the staging DB only | **COMPLETED BUT NOT VERIFIED** | Atlas does not allow user and role listing over a database connection (`usersInfo` → AtlasError). Check in Atlas (see "Check the Atlas user" below). |
| 6 | Refuses to connect to production | COMPLETED AND VERIFIED (locally) | Unit-tested, and started locally with `APP_ENV=staging` + `station_bicycles` → refuses to start. On the server, the extra protection is the Atlas user role (item 5): `station_staging` should not even be able to read `station_bicycles`. |
| 7 | Staging site talks only to the staging API | COMPLETED AND VERIFIED | The deployed bundle contains `staging-api.stationbicycles.co.uk` and not `https://api.stationbicycles.co.uk`. Old image addresses `/images/uploads/…` redirect 301 to `staging-api`. CORS on the staging API allows only `https://new.stationbicycles.co.uk`; another origin gets no CORS header. |
| 8 | Images | COMPLETED AND VERIFIED, with known gaps | **1,205 of 1,221** product images load from `staging-api` (200, image/*). The 16 that fail are known: see `image-recovery-report.md` and section 8 of `current-status.md`. |
| 9 | Staging emails go only to the test inbox | **PENDING (retest)** | The code forces all staging mail to `EMAIL_REDIRECT_TO` and marks the subject `[STAGING for …]`. Tested locally: 35 of 35 checks pass. The live check was blocked: the staging login limit (10 attempts per 15 min per network address) had been used up from your office's address (HTTP 429). See section 5. |
| 10 | noindex | COMPLETED AND VERIFIED (site) / PENDING (API) | Every `new.` response has `X-Robots-Tag: noindex, nofollow` (home, robots, sitemap, llms, FAQ, 404, info pages). The API's `robots.txt` is `Disallow: /`. The API's `X-Robots-Tag` header was missing on `/api/health` and image routes; this is fixed in `2e4c60e` and appears after you deploy it. |
| 11 | sitemap, robots.txt, FAQ, llms.txt | COMPLETED AND VERIFIED | `/sitemap.xml` 200 (1,393 URLs) · `/robots.txt` 200 · `/faq/` 200 · `/llms.txt` 200 (90 lines). `robots.txt` and the sitemap name `https://www.stationbicycles.co.uk`, as intended for production. |
| 12 | Legacy URLs, redirects and 404s | COMPLETED AND VERIFIED, 7 pending deploy | 1,757 old URLs tested by content: **1,750 pass**. `index.php?_a=viewCat&catId=53` → 200. An unknown page → **404**. `http://new.` → 301 to https. The 7 failures are the redirect corrections already in `2e4c60e`: 5 now go to better pages, and 2 (`info_114`, `cat_290`) become 404. |
| 13 | API source code not downloadable | COMPLETED AND VERIFIED | `staging-api` returns 404 for `/src/server.js`, `/src/app.js`, `/package.json`, `/package-lock.json`, `/loader.cjs`, `/.env`, `/tmp/restart.txt`, `/.git/config`, `/node_modules/…` (9 of 9). For comparison, the production `api.` still serves these (200). |
| 14 | Staging sends no tracking to live accounts | COMPLETED AND VERIFIED | No `AW-`, `G-` or `GTM-` IDs in the staging bundle or home page. |

Full machine output: `test-results/final-test-summary.md`, `test-results/final-test-results.csv`, `test-results/final-url-mapping.csv`.

## 5. Order and email workflow on the live staging site

See the "Live order test" section at the end of this file for the result.

## Check the Atlas user (item 5): one step for you

1. cloud.mongodb.com → your project → **Security → Database Access**.
2. Find `station_staging` and click **Edit**.
3. Under **Database User Privileges** there must be exactly one entry: **Specific Privileges → `readWrite` @ `station_bicycles_staging`**.
4. There must be **no** `readWriteAnyDatabase`, `readAnyDatabase`, `atlasAdmin` or "Built-in Role" entry. If there is, delete it and click **Update User**.

## Next step for you: deploy the latest commit to staging

1. cPanel → **Git™ Version Control** → the repository → **Manage** → **Pull or Deploy**.
2. Click **Update from Remote**. The "HEAD Commit" should become `2e4c60e`.
3. Click **Deploy HEAD Commit**.
4. cPanel → **Setup Node.js App** → the staging app → **Restart**.

Then tell me, and I will re-run the test suite. This changes only `new.stationbicycles.co.uk` and `/home/leabridg/staging-api-app`.

## Live order test (8 Dec 2026, 14:24, live staging API)

The test script first read the live email configuration and would have stopped if the API was in live-email mode.

| Check | Result |
|---|---|
| Email configuration reported by the live staging API | `appEnv: staging`, **`emailMode: disabled`**, `redirectTo: ""`, SMTP configured. **`EMAIL_REDIRECT_TO` is missing on the live app**, so staging sends no email at all. That is safe, but the email test cannot run. |
| Product ETC Gel Saddle Covers (£17.99) ordered, Pay on Collection | **201**, order `EC-854840-825`, status **Pending**, payment **Unpaid**, even though the request also sent `paymentStatus: "Paid"` |
| Same order submitted twice at the same moment | second reply **200** with the **same** order (no duplicate) |
| Customer and shop emails | both queued (`pending`), not sent, because email is disabled |
| Admin: record payment without a note | **400** (refused) |
| Admin: record payment with a note | **200**, Paid, `paidBy` and `paidAt` recorded |
| Admin orders without login | **401** |
| Where the order was stored | `station_bicycles_staging`: 1 · `station_bicycles` (production): 0 |
| Clean-up | the test order, its 2 queued emails and the temporary admin were deleted. Staging has 0 orders and 0 queued emails. |

**To fix (you):** cPanel → Setup Node.js App → staging app → Environment variables → add `EMAIL_REDIRECT_TO` = your test inbox address (exactly this name) → **Save** → **Restart**. Then I re-run this test, including the emails.
