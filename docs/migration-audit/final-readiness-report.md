# Station Bicycles — Final Migration Readiness & Production Transfer Audit

Date: 8 December 2026. Staging commit verified: `d39b5b8` (the commit cPanel deployed).
Scope: read-only checks, plus staging only. Nothing was changed on production DNS, the old PHP site, IONOS hosting, Google Ads or the database.

**Overall verdict: NOT READY to switch the domain yet.** Staging works and passes its tests. Five items block the switch (section 0). None is caused by the new site's code. They are missing data, missing business features and hosting confirmations.

---

## 0. Summary

### Blockers (must be resolved before the switch)

| # | Blocker | Why it matters | Who |
|---|---|---|---|
| B1 | **The latest IONOS database cannot be exported** (IONOS fault, "Access denied for user dbu5401793"). | New, renamed and deleted products, and prices and stock since May 2024, cannot be compared. The 348 missing URLs cannot be resolved without it. | IONOS support / owner |
| B2 | **No online payment.** The old site took PayPal. The new checkout offers "Card / Online" as a label only: no payment gateway exists. | A customer choosing "Card / Online" places an unpaid order. | Owner decision: add PayPal/Stripe, or remove the option |
| B3 | **No order or enquiry notification emails.** The backend only sends password-reset emails. Orders and contact messages are saved to the database and visible only in admin. | The shop would not be told about new orders or enquiries. CubeCart emailed them. | Development (needs approval) |
| B4 | **Staging and production share one database** (`station_bicycles`) and one API. | Staging test orders would appear as real orders. This breaks the rule "use separate staging and production configurations". | HAW (second Node app) + development |
| B5 | **HAW confirmations outstanding** (section 4.2): SSL issuance for the root domain and www, Node limits, backups. | The switch cannot be planned without them. | Owner → HAW support |

### Urgent, separate from the migration

**The live site is down.** Every page on www.stationbicycles.co.uk returns **HTTP 200** containing only "Access denied for user 'dbu5401793'…".
- Google reads these as empty pages (soft 404). The longer this lasts, the more rankings are lost.
- Rolling back to the old site is only meaningful once IONOS restores its database. Until then, the new site is the only working version.
- This is the strongest argument for scheduling the switch soon after B1–B5 are closed.

### Ready (verified)

- URL preservation:
  - 1,329 of 1,334 live old URLs open the correct page, checked by content.
  - All `index.php` legacy routes work.
  - Unknown URLs return a real 404.
  - http→https, `/home.html` and `/index.html` return 301.
- Images: 1,234 of 1,450 old image URLs redirect to the real image.
- SEO is unchanged or better:
  - same titles, descriptions and canonicals;
  - crawlable text doubled;
  - valid Product, BreadcrumbList, BikeStore and FAQPage data;
  - sitemap (1,393 URLs), robots.txt, llms.txt and the FAQ page.
- Mobile layout shift is fixed (CLS 0 on home and category pages).
- Tracking is ready:
  - consent banner;
  - Google Ads, GTM and Meta Pixel IDs preserved;
  - nothing loads before consent;
  - staging runs in dry-run mode with zero third-party requests (verified again today).
- Security:
  - admin API returns 401 without login;
  - CORS allows only the real site origins;
  - HSTS, nosniff and frame headers set;
  - login rate limiting;
  - no secrets in git history or the frontend bundle.

### Needs your approval or decision

| Item | Section |
|---|---|
| Which payment method(s) to support (B2) | 5 |
| Add order and enquiry notification emails (B3) | 5 |
| Separate staging database and API (B4) | 4.3 |
| 2 redirect changes, 2 redirect questions, and what to do with 5 rejected/failed redirects | 2.2 |
| Gift vouchers: the old site had them, the new site does not | 5 |
| Content conflicts found earlier (delivery page vs £15 delivery, second WhatsApp number, 90% vs 99%, service prices, address "Arch 1") | 5.3 |
| The FAQ draft wording (`frontend/src/data/faq.json`) | 6 |
| DNS change on switch day (section 4.1), and only then | 7 |

---

## 1. Phase A — staging verification (`d39b5b8`)

cPanel showed `9fc2105` as deployed first. The truncation bug found in that build was fixed in `d39b5b8`, which you then deployed. Its output was confirmed: legacy URLs now serve the prerendered pages, and the `.htaccess` tail rules are present.

| Test | Result | Evidence |
|---|---|---|
| 1,757 old URLs | See table below | `phase2-report.md` §4 |
| 75 prepared redirects | 72 one-hop 301 → live page; 3 → 404 | `redirect-review.csv` |
| 1,450 old images | 1,234 OK; 216 missing | `image-recovery-list.csv` |
| Homepage (desktop and 375 px phone) | PASS: no horizontal scroll, no broken images, CLS 0 | browser |
| Category page `cat_53` | PASS: 6 products, breadcrumb, correct title and canonical | browser |
| Product page via `index.php?_a=viewProd&productId=1288` | PASS: correct product, £89.99 → sale £74.99, image, stock (1) | browser + API |
| Cart | PASS: add → header "1 Items @ £74.99" → `/cart` lists item and total; cleared afterwards | browser |
| Checkout | Page renders. **No test order submitted** (it would write to the shared live DB, see B4) | — |
| Search `/search?q=helmet` | PASS: 26 results | browser + API |
| Contact (`index.php?_a=contactus`) | PASS: page, correct phone and hours, form fields. Empty submission rejected (400). **No real message sent** | browser + API |
| Admin `/admin` | Login page renders. `/api/admin/stats`, `/orders`, `/customers` and `/settings` → 401 without login. Credentials not entered | browser + curl |
| `index.php?_a=viewCat&catId=53` / `viewDoc&docId=3` | PASS: correct category and Terms page | browser |
| FAQ, llms.txt, sitemap, robots | PASS | curl |
| HTTP→HTTPS, 404 handling | PASS | curl |
| noindex on staging | PASS: `X-Robots-Tag: noindex, nofollow` on every response | curl |
| Tracking dry-run on staging | PASS: after Accept, log shows `live:false`; 0 requests to Google or Facebook domains | browser |

Old URL results (content-checked, not just HTTP 200):

| Group | Count | Result |
|---|---|---|
| Same URL | 729 | 725 correct page; 4 → 404 (hidden categories 188, 212, 17, 140) |
| Served, canonical differs | 605 | 604 correct page; 1 → 404 (hidden category 119) |
| Redirect prepared | 75 | 72 → correct page; 3 → hidden cat_217 (404) |
| Missing, no redirect | 348 | 404 (correct until the latest DB is available) |

Minor findings:

- `/styleImages/bgwak.jpg`: the footer background image is missing on both the new site and the Wayback copy. A solid colour shows instead. Cosmetic only.
- An `index.php?_a=viewCat` with a non-existent ID shows "Category not found" with HTTP 200 and no `noindex`. Only 2 such query URLs exist in the old index, so the risk is low. A one-line `noindex` fix is recommended.
- The 5 hidden categories (188, 212, 17, 140, 119) are hidden in the current DB. Decide after the latest DB: unhide them, redirect to a verified equivalent, or leave them as 404.

### 1.1 The 216 missing images

Full list, one row per file: **`image-recovery-list.csv`**. Columns: old URL, filename, folder, DB references, status, recovery source, replacement (always "NONE — do not substitute").

| Folder | Missing | Still used by a live DB record |
|---|---|---|
| images/uploads/bikes | 3 | 3 (products 210 Ridgeback MX25, 215 Barracuda Azzurri, 225 Raleigh Stowaway Ladies) |
| images/uploads/catImages | 54 | 14 categories (Folding, Racing, Mountain, Dawes, Our Bikes, Accessories, Baskets, Single Speed, Genesis, Inner Tubes, Kids, BMX, Maintenance; Chelsea Club hidden) |
| images/uploads/docImages | 54 | 6 (info pages 6 Return Policy, 7 Jobs, 13 Help) |
| images/uploads/thumbs | 58 | 0 |
| images/uploads/tiny | 28 | 0 |
| uploads/banners | 11 | 0 |
| uploads/flashbanner | 8 | 1 (inactive "winter" banner) |
| **Total** | **216** | **24 referenced, 192 old URLs only** |

How to recover them from IONOS. This is read-only on the old site, so nothing is deleted.

1. IONOS → Hosting → Webspace Explorer (or SFTP with the IONOS SFTP user) → CubeCart root folder.
2. Download these folders whole: `images/uploads/` (subfolders `bikes`, `catImages`, `docImages`, `thumbs`, `tiny`) and `uploads/` (or `images/uploads/banners` and `flashbanner`, depending on where CubeCart stored them).
3. If a file is absent from the webspace, try IONOS → Backup & Restore (webspace backups, if the plan includes them), then the Wayback Machine for the exact old URL.
4. Send me the folders. I will check each of the 216 filenames against the list, copy only exact matches to the API's `public/` folders, and re-run the image test.
5. Thumbs and tiny files are generated sizes. If only the full-size original exists, a resized copy of the same image is legitimate. Different images will not be substituted.

---

## 2. Phase B — URL and image recovery

### 2.1 Final URL mapping

`url-mapping.csv` (1,757 rows) remains the mapping. It is final for 1,334 URLs. The 75 redirects and 348 missing URLs stay provisional until the latest IONOS DB is compared (Phase C), because most of those IDs (products 1789–1939, categories 245–318) were probably created after the May 2024 DB copy. If they exist in the latest DB, they get their real page and need no redirect.

### 2.2 Review of the 75 redirects (`redirect-review.csv`)

| Verdict | Count | Meaning |
|---|---|---|
| PASS (provisional) | 56 | One hop to a closely related live page |
| PASS (parent category) | 10 | No dedicated category exists; goes to the parent (gravel, hydration ×3, rider protection ×4, EMU, Ezego) |
| CHANGE | 2 | A verified better target exists:<br>• `cat_278` brake pads → Disc Brake Pads `cat_222`<br>• `prod_1908` carrier plate → Carriers and Parts `cat_100`, not Car Racks |
| REVIEW | 2 | `cat_275` and `prod_1821`, bar tape → Grips. You decide: Grips or Accessories |
| FAIL | 3 | `cat_270`, `prod_1789`, `prod_1924` → Gloves `cat_217`, which is hidden with 0 products |
| REJECT | 2 | • `info_114` Cycle Security Pledge → homepage (not allowed)<br>• `cat_290` Gift Voucher → empty search (soft 404) |

Recommendation:
- Hold all 75 until Phase C.
- Then apply the 2 CHANGE items.
- Remove the 5 FAIL and REJECT redirects, so those URLs return a real 404, unless the latest DB gives them a real page.
- Nothing will be redirected to the homepage.

### 2.3 The 348 missing URLs

Blocked by B1. Without the latest DB, any destination would be a guess, which you ruled out. They correctly return 404 now.

---

## 3. Phase C — latest IONOS database (BLOCKED by B1)

Current MongoDB (`station_bicycles`, MongoDB 8.0, 7.7 MB):

| Collection | Count |
|---|---|
| products | 1,246 |
| categories | 135 |
| documentpages | 18 |
| reviews | 117 |
| banners | 39 |
| users | 1,623 |
| orders, contactmessages, servicebookings, newslettersubscribers | 0 |

The plan once IONOS restores database access:

1. **Backup first.** Run `mongodump` of `station_bicycles` to a dated archive, keep it in 2 places, and test-restore it into a scratch DB before anything else.
2. Export the IONOS MySQL DB. Use phpMyAdmin → Export → SQL with structure and data; or ask IONOS support for a dump, since the DB user is currently locked out.
3. Import it into a separate MySQL or MariaDB instance. Never into the live one.
4. Compare, by legacy ID, against MongoDB:
   - products: new, deleted, renamed (name or SEF path), price, sale price, stock, image filename, category assignment;
   - categories: new, deleted, renamed, moved, hidden;
   - info pages: new, deleted, changed;
   - orders, customers and reviews since May 2024;
   - image references not present on the API.
5. Write `database-migration-report.md` plus CSVs.
6. You approve.
7. Import into a **new** database (`station_bicycles_v2`). Switch the API's `MONGODB_URI` only after the staging checks pass. The old DB stays untouched as the rollback.
8. Regenerate the prerendered pages and sitemap, then re-run the full 1,757-URL test.

No overwrite of `station_bicycles` happens at any point.

---

## 4. Phase D — hosting, DNS, email, security

### 4.1 DNS inventory (read 8 Dec 2026 from public DNS)

Nameservers are IONOS (`ns1078.ui-dns.biz/.com/.de/.org`). SOA hostmaster is `hostmaster.1and1.co.uk`.

| Name | Type | Current value | TTL | After switch | Change? |
|---|---|---|---|---|---|
| @ | A | 217.160.0.79 (IONOS) | 3600 | **HAW server IP (expected 69.72.244.203; HAW to confirm)** | **YES** |
| www | A | 217.160.0.79 (IONOS) | 789 | **same HAW IP** | **YES** |
| @ | AAAA | none | — | none (do not add unless HAW gives an IPv6 address for the site) | no |
| @ | MX | mx00.ionos.co.uk, mx01.ionos.co.uk (priority 10) | 3600 | unchanged | no |
| @ | TXT (SPF) | `v=spf1 include:_spf-eu.ionos.com ~all` | 3600 | unchanged (see note E1) | no* |
| s1-ionos._domainkey | CNAME | s1.dkim.ionos.com | 3600 | unchanged | no |
| s2-ionos._domainkey | CNAME | s2.dkim.ionos.com | 3600 | unchanged | no |
| _dmarc | CNAME | dmarc.ionos.co.uk (`v=DMARC1; p=none;`) | 3600 | unchanged | no |
| autodiscover | CNAME | adsredir.ionos.info | 3600 | unchanged | no |
| ftp | A | 217.160.223.215 (IONOS) | 3600 | unchanged (needed to reach old hosting) | no |
| new | A | 69.72.244.203 (HAW, staging) | 3600 | unchanged | no |
| api | A | 69.72.244.203 (HAW) | 3600 | unchanged | no |
| blog | A | 69.72.244.203 (HAW) | 60 | unchanged | no |
| CAA | — | none | — | none (none means any CA may issue; fine) | no |

Only **2 records change**: `@ A` and `www A`. Nameservers do not change.

Public DNS cannot list every record, so the owner should export or screenshot the full IONOS DNS page before the switch. That confirms nothing was missed, for example a Google site-verification TXT or another subdomain.

- **E1:** if the new site's SMTP sends from an IONOS mailbox via `smtp.ionos.co.uk`, SPF and DKIM already cover it. If it uses HAW's mail server, SPF must add HAW. HAW or the owner should tell me which SMTP host is set on the API, without the password.
- **TTL step:** 24–48 hours before the switch, lower `@` and `www` to 300 s, so both the switch and a rollback spread in minutes.

### 4.2 SSL

| Host | Certificate now | Expires | Notes |
|---|---|---|---|
| stationbicycles.co.uk, www | IONOS Sectigo wildcard `*.stationbicycles.co.uk` | 20 Jan 2027 | Stays on IONOS; does not move to HAW |
| new, api | Let's Encrypt (HAW AutoSSL), one cert covering both | 7 Mar 2027 | Auto-renews |
| blog | Let's Encrypt (HAW) | 6 Jan 2027 | Auto-renews |

HAW's AutoSSL can only issue a certificate for the root domain and www once DNS points at HAW. Expect a short window, usually minutes, where https shows a certificate warning, unless HAW can pre-issue.

**Ask HAW:**
- Can they run AutoSSL immediately after the switch?
- Do they support DNS-01 validation with an `_acme-challenge` TXT record at IONOS? That would remove the gap.
- Alternatively, could an IONOS certificate be installed on HAW? IONOS normally does not release the private key.

### 4.3 HAW hosting and production environment

Verified from outside:
- **Node API runs:** `/api/health` → online. Production mode: localhost origins are refused.
- **Process restart** on deploy via `tmp/restart.txt` (Passenger).
- **CORS:** allows exactly `https://www.stationbicycles.co.uk`, `https://stationbicycles.co.uk` and `https://new.stationbicycles.co.uk`.
- **SMTP and `PUBLIC_SITE_URL`** are configured on the server: forgot-password does not return 503.
- **Image serving:** `/images/*` and `/uploads/*` are static from `public/`.
- **Security headers:** helmet (CSP on API, HSTS, nosniff, SAMEORIGIN).
- **Auth:**
  - JWT, minimum 32-byte secret enforced at start-up, 7-day expiry;
  - token stored in `localStorage` (no cookies);
  - login, register and reset are rate-limited.

Environment variables. Names only; values must never be in git:

| Backend (HAW Node app settings) | Purpose |
|---|---|
| NODE_ENV=production | Disables localhost CORS |
| PORT | Set by Passenger |
| MONGODB_URI | Atlas connection. **Production needs its own DB user and password, not the staging one** |
| JWT_SECRET | ≥32 bytes. **New value for production** (this logs everyone out once, which is expected) |
| CORS_ORIGIN | Production: www and root only |
| PUBLIC_SITE_URL | `https://www.stationbicycles.co.uk` |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM | Email |
| CLOUDINARY_* (optional) | Only if Cloudinary is used for uploads |

| Frontend (`frontend/.env.production`, public by design, no secrets) | |
|---|---|
| VITE_API_URL, VITE_PUBLIC_SITE_URL, VITE_GTM_ID, VITE_GOOGLE_ADS_ID, VITE_GOOGLE_ADS_SALE_LABEL, VITE_FB_PIXEL_ID, VITE_TRACKING_HOSTS | These are public IDs that appear in every page, as on the old site. Git history was searched: no database URI or secret was ever committed. |

**Separation (B4).** Staging and production need separate databases and APIs. Recommended layout:

- **Production:** `api.stationbicycles.co.uk` → DB `station_bicycles` (or `_v2` after Phase C). Frontend at `www`.
- **Staging:** a second HAW Node app, for example `api-staging.stationbicycles.co.uk` → DB `station_bicycles_staging` (a copy), with its own DB user and JWT secret. `new.stationbicycles.co.uk` is rebuilt to use it.

**Ask HAW:**
1. Node.js version and memory/CPU/process limits for the Node app; whether a second Node app is allowed.
2. Whether `stationbicycles.co.uk` can be added as an addon or alias domain with its own document root, and whether a deploy path can be added to `.cpanel.yml`.
3. AutoSSL timing and DNS-01 support (4.2).
4. Exact IP address for the root domain (is 69.72.244.203 correct and dedicated or shared?).
5. Backups: frequency and retention of home-directory backups; how to restore.
6. Where Node logs go (stderr/Passenger log) and how long they are kept.
7. Upload size limits (the admin upload is 5 MB) and disk quota.
8. Outbound SMTP on ports 587/465 allowed.

**MongoDB Atlas — owner to confirm in the Atlas console** (cannot be seen from outside):
- Cluster tier. The free M0 tier has **no automatic backups** and a 500-connection limit. If it is M0, upgrade to at least M10, or schedule a daily `mongodump`.
- Network access list: should contain HAW's server IP only, not `0.0.0.0/0`.
- Separate DB users for staging and production.

### 4.4 Security notes

- Open dependency advisory: `react-router` (high) needs the v7 upgrade. It should be done and tested on staging before the switch.
- The JWT is in `localStorage`. This is acceptable because all CMS HTML is sanitised, but keep third-party scripts limited to GTM, Ads and Pixel.
- The old site's `index.php` guard files in image folders are harmless.

---

## 5. Phase E — business functionality

### 5.1 Feature comparison

| Feature | Old CubeCart site | New site | Status |
|---|---|---|---|
| Catalogue, categories, product pages | Yes | Yes, same URLs | ✅ |
| Search | Yes | Yes (`/search`, `index.php?_a=searchStr`) | ✅ |
| Basket | Yes | Yes | ✅ |
| Checkout: store collection / UK delivery | Yes | Yes | ✅ (delivery wording conflict, 5.3) |
| **Online payment (PayPal)** | Yes (PayPal) | **No gateway** | ❌ B2 |
| Customer accounts, login, register, password reset | Yes | Yes | ✅ |
| **Order email to shop and customer** | Yes | **No** | ❌ B3 |
| **Contact form email** | Yes | Saved to admin only | ❌ B3 |
| **Gift vouchers** | Yes (`index.php?_a=giftCert`) | No | ⚠️ owner decision |
| Product reviews | Yes | Yes (117 imported from the old site) | ✅ |
| Tell a friend | Yes | Route works (shell) | ✅ |
| Sale items | Yes | Yes | ✅ |
| Info pages (delivery, returns, terms, jobs…) | Yes | Yes | ✅ |
| Admin: products, categories, orders, pages, banners, customers | Yes | Yes | ✅ |
| Service booking | — | Yes (new) | ➕ |
| WhatsApp and Tawk chat | Yes | Yes | ✅ |

### 5.2 Search Console checklist (existing property `http://stationbicycles.co.uk/`, account stationcyclesuk@gmail.com)

Baseline, last 3 months: 152 clicks, 10.6k impressions, 1.4% CTR, average position 21.7.

1. Before the switch: export the Performance report (queries and pages, 16 months) and the Pages/indexing report as the baseline.
2. Check whether `https://www.stationbicycles.co.uk/` is already verified. Add a **Domain property** (`stationbicycles.co.uk`, DNS TXT verification) only if no domain property exists. It covers http/https/www in one place and is not a duplicate of a URL-prefix property. The DNS TXT needs your approval.
3. Do not use the Change of Address tool: the domain is not changing.
4. On switch day: submit `https://www.stationbicycles.co.uk/sitemap.xml`. Use URL Inspection → Request indexing on the homepage and the top 10 landing pages from the baseline.
5. Days 1–14: watch Pages → "Not found (404)" and "Soft 404"; Core Web Vitals; manual actions. Compare clicks and impressions weekly against the baseline.
6. The robots.txt on the new site already points to the https sitemap. The old robots.txt pointed to `http://stationbicycles.co.uk/sitemap.xml`.

### 5.3 Content conflicts awaiting the owner (from Phase 2)

- Delivery page says "not delivering", but checkout offers £15 UK delivery.
- Cash for Bikes lists a second WhatsApp number, +44 7440 293974.
- Repairs: "90%" vs "99%" same day.
- Cycle Scheme text appears copied from Cyclescheme.
- Booking modal prices £40/£60/£80 vs Service A £45.
- Hours board image "Arch 1 Upper Walthamstow Road" vs text "1 Upper Walthamstow Road".
- Footer "Cycle Security Pledge" link points to a page that no longer exists.

### 5.4 Tracking

- **Preserved:**
  - GTM `GTM-W3N8K7T`;
  - Google Ads `AW-1027098777` (Website sale label);
  - Meta Pixel `881807249456041`.
- **Changes vs the old site:**
  - Consent Mode v2 banner added (required under UK GDPR/PECR);
  - the Ads sale conversion now fires only on a real order with value and order number (the old site fired it on every page);
  - dead UA tags removed.
- **No GA4 exists.** Creating one needs your approval.
- On switch day, tracking becomes live only on www/root. Then verify with Google Tag Assistant and Meta Pixel Helper. No Ads settings are changed.

### 5.5 Google Business Profile — owner to check (I cannot log in)

The website now states the following. The profile must match exactly:

- **Name:** Station Bicycles
- **Address:** 1 Upper Walthamstow Road, London E17 3QG (confirm whether "Arch 1" is part of the official address)
- **Phone:** 020 8520 6988
- **Hours:** Mon–Fri 9:00–18:30, Sat 9:00–18:00, Sun 11:00–17:00, bank holidays 10:00–17:00
- **Website:** `https://www.stationbicycles.co.uk/`
- **Review link:** copy it from the GBP dashboard ("Ask for reviews"). It can then be added to the site and order emails. No reviews will be written or schema-marked as self-reviews.

### 5.6 AI search readiness

- `llms.txt` and the FAQ page are live.
- Crawlers are allowed in robots.txt; staging is noindex.
- Structured data is valid. Business facts are consistent across pages.
- Nothing can guarantee that AI assistants will recommend the shop. These steps only make the information accurate and easy to read.

### 5.7 Performance (lab measurement on staging, phone viewport, warm connection)

| Page | CLS | LCP | TTFB |
|---|---|---|---|
| Home | 0 | 0.46 s | 0.15 s |
| Category (cat_53) | 0 | 0.89 s | 0.29 s |

- Under a slowed 1.5 s API (Phase 2), CLS is 0–0.006 on all page types.
- The PageSpeed API daily quota was exhausted, so field data (CrUX) and INP must be read from Search Console → Core Web Vitals about 28 days after the switch.

---

## 6. Phase F — production migration plan (for approval; nothing done yet)

1. **Preconditions.** All blockers B1–B5 are closed, and you have approved the redirect decisions, content fixes and FAQ wording.
2. **Backups (T-1 day):**
   - `mongodump` of the production DB, test-restored;
   - IONOS webspace downloaded (all files);
   - IONOS MySQL export (once possible);
   - screenshot and export of the full IONOS DNS zone;
   - HAW full backup of `leabridg`.
3. **Production configuration on HAW:**
   - add the `stationbicycles.co.uk` domain with document root `/home/leabridg/stationbicycles.co.uk`;
   - production API environment with new DB user, new JWT secret, production CORS and SMTP;
   - staging moved to its own API and DB (B4).
4. **Deploy:** extend `.cpanel.yml` with a production target that copies `frontend/dist` to the production document root. Deploy, then test with a hosts-file override: point www and root at the HAW IP on one PC only. This tests real production before DNS changes. The noindex header must be absent on www.
5. **Full test via the hosts override:**
   - the 1,757-URL script against www;
   - images;
   - checkout with a test order, then deleted;
   - payment in sandbox mode;
   - order and contact emails received;
   - admin login;
   - tracking in live mode with Tag Assistant (no test purchase conversion).
6. **TTL:** lower `@` and `www` to 300 s, 24–48 h before the switch.
7. **Switch (with your explicit approval only), at a quiet time:** change `@ A` and `www A` at IONOS to the HAW IP. Nothing else in DNS changes, and nameservers stay at IONOS.
8. **SSL:** HAW runs AutoSSL for root and www immediately. Check both hosts show a valid certificate.
9. **Verify live:**
   - re-run the URL and image script against www;
   - http→https and root→www;
   - email still flows (send and receive a test to info@);
   - autodiscover and MX unchanged;
   - tracking fires once per page view after consent.
10. **Search Console:** submit the sitemap, request indexing of the top pages, and start the 14-day monitoring (5.2).
11. **Keep the old hosting:** the IONOS webspace, MySQL DB and `ftp` record stay untouched for at least 30 days, and until you confirm the new site is fully verified.
12. **After 7 days of stable traffic:** raise the TTL back to 3600. Apply the outstanding redirect decisions.
13. **Sign-off report:** live test results, Search Console comparison against the baseline, and remaining items.

### Rollback plan

- **Trigger, within the first 72 h:**
  - checkout or orders fail;
  - email is affected;
  - more than 1% of old URLs return the wrong page;
  - a certificate cannot be issued.
- **Action:** at IONOS, set `@ A` and `www A` back to `217.160.0.79`. With TTL 300, this reaches most visitors within about 5–15 minutes. Nothing else needs undoing, because MX, SPF, DKIM, DMARC and autodiscover were never changed.
- **Data:** orders placed on the new site during the window stay in MongoDB and are exported for manual handling.
- **Caveat:** rollback only helps if the old site works. Today it shows a database error (section 0). IONOS must restore its database first. Otherwise rollback means "return to a broken site".

---

## 7. Phase G — waiting for your approval

Nothing below happens without your explicit "yes":
- Any DNS change.
- Creating Search Console properties or TXT records.
- GA4 creation.
- Ads or Pixel changes.
- A payment provider account.
- The database import.
- Redirect changes.
- The production deploy.

## Files produced in this audit (`docs/migration-audit/`)

- `final-readiness-report.md`: this report.
- `image-recovery-list.csv`: the 216 missing images.
- `redirect-review.csv`: 75 redirects with verdicts.
- `phase2-report.md`: "after deploy" section completed.
- `url-mapping.csv`, `metadata-comparison.csv`, `tracking-inventory.md`, `phase1-audit-report.md`: earlier phases.
- Scripts, read-only: `backend/src/scripts/auditImageRefs.mjs` and `auditRedirects.mjs`.
