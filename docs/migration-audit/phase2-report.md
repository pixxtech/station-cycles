# Station Bicycles — Phase 2 Report (staging only)

**Date:** 8 December 2026
**Scope:**
- **Staging:** new.stationbicycles.co.uk + api.stationbicycles.co.uk.
- **Not touched:** the old PHP site, DNS, the production domain and the databases. The database was only read, never written.
- **Not finalised:** none of the 348 redirects without a confirmed destination.

**Code:**
- Branch `phase2-staging`, fast-forwarded into `main` on GitHub (the cPanel source).
- Rollback point: branch `backup/pre-phase2-main`, which is the exact state before Phase 2.
- Commits: `9160a05` (the earlier prepared work, saved first), `1e8f1a8`, `4224d93`, `eabd49d`.

> **Deployment status:** pushed to GitHub. Staging still serves the previous build until it is deployed from cPanel (Git Version Control → station repo → *Update from Remote* → *Deploy HEAD Commit*). The results in §4 marked "staging (after)" are filled in after that deploy.

---

## 1. Complete list of changes

### 1.1 Server rules (`frontend/public/.htaccess`)

| Change | Why |
|---|---|
| Unknown URLs now return **HTTP 404** (`RewriteRule ^ - [R=404]`) with the site's own Page Not Found screen (`ErrorDocument 404 /index.html`) | Previously every unknown URL returned 200: a "soft 404". |
| The React app is served only for its real routes (`/index.php`, `/cart`, `/checkout`, `/login`, `/register`, `/account`, `/admin`, `/search`, `/category/…`, `/product/…`, `/tellafriend/tell_N.html`, `_saleItems`, `search_…`) | Needed for the real-404 rule above. |
| Missing `cat_/prod_/info_` IDs return 404 (no change in behaviour, now via the site's 404 page) | — |
| **http → https** for `www.stationbicycles.co.uk` and `new.stationbicycles.co.uk` | Staging served plain http. |
| `/home.html` and `/index.html` → 301 to `/` | Duplicate homepage addresses. |
| `X-Robots-Tag: noindex, nofollow` on **new.stationbicycles.co.uk only** | Keeps staging out of Google. The live domain is unaffected (host-specific rule). |
| `Cache-Control: max-age=1 year, immutable` on hashed JS/CSS; `no-cache` on HTML/XML/TXT | The JS bundle had no cache header. |
| Old image paths `/images/uploads/*` and `/uploads/*` → 301 to the API host | Prepared earlier, now deployed. |
| `/skins/Station_Cycles/styleImages/*` → `/styleImages/*` | Prepared earlier, now deployed. |
| 75 legacy 301s (from `legacyRedirects.json`) | **Provisional, staging only.** These are my suggested targets and need your review. They are not final. |

### 1.2 Layout stability / mobile performance

- **Logo:** `width=599 height=103` plus CSS aspect-ratio. It is at the top of every page, and the whole page used to jump when it loaded.
- **Hero banner:**
  - On phones it has a fixed 717:308 shape, including the "Loading banners…" placeholder. All banners are 717×308.
  - `fetchpriority=high` is set on the first banner.
  - Alt text: titles such as "a" are replaced with "Station Bicycles offers".
- **Welcome image:** reserved size (198×370).
- **Phones:** the main content area reserves one screen height, so the sidebar, which sits below it on phones, no longer appears first and then jumps away. This was the biggest mobile shift (0.64).
- **Info page images:** reserved square box with `object-fit: contain`.
- **Lazy loading:** grid, top-seller, related-product and footer images use `loading="lazy"` and `decoding="async"`, with fixed sizes.
- **Opening-hours board:** proper alt text on all four images ("Find us…", "Call us…", "Email us…", full opening hours). The hours are in images, so screen readers and crawlers previously got nothing.

### 1.3 Tracking (details in `tracking-inventory.md`)

- **Existing IDs only:**
  - GTM-W3N8K7T
  - Google Ads AW-1027098777, plus the "Website sale" label
  - Meta Pixel 881807249456041
- **Not created or carried over:** no new IDs. UA IDs are not carried over (retired by Google). GA4 is supported but left empty until you create a property.
- **One event per page:**
  - One `config` per ID.
  - One page view per page, including in-app navigation.
- **Sale conversion:** fires only on a real order confirmation, with order number and value, once per order.
- **Cookie consent bar:**
  - Accept and Reject, with Google Consent Mode v2.
  - Nothing that sets cookies loads before Accept.
  - Positioned so the Tawk chat bubble does not cover it.
- **Staging dry-run:** tags never load or send on staging or localhost. Calls are only logged, so testing never pollutes the live Ads or Meta accounts.

### 1.4 Content corrections (business information)

| Where | Was | Now | Source |
|---|---|---|---|
| Product page price fallback and out-of-stock note | "Call **020 8952 5085**" (not Station's number) | 020 8520 6988 | Old site |
| Product page availability cell | "Call **020 7388 7899**" (not Station's number) | 020 8520 6988 | Old site |
| Contact page phone | 020 8520 **7557** | 020 8520 6988 (click-to-call) | Old contact page |
| Contact page hours | Mon–Sat 9:30–6:30; Sun & BH 11–5 | Mon–Fri 9:00–6:30, Sat 9:00–6:00, Sun 11:00–5:00, BH 10:00–5:00 | Old contact page + hours board |
| Directions (`business.js`, JSON-LD, llms.txt) | "Next to Wood Street railway station (Overground)…" (my earlier wording) | The old contact page's own wording, plus its parking note | Old contact page |

### 1.5 Technical SEO / prerendered pages (`backend/src/scripts/prerenderStatic.js`)

- **Full page text** in the crawler-readable HTML instead of a 300-character summary. Total text: **498k → 1.06M characters** across 1,392 pages. For example, Repair/Services went from about 100 to about 5,200 characters, which matches the old PHP site.
  - Stored HTML is cleaned by the new `backend/src/utils/safeHtml.js` (tests included), which removes scripts, iframes, styles and event handlers.
- **BreadcrumbList** structured data on 1,373 category and product pages.
- **Product structured data:**
  - Stock: **availability is stated only where the shop tracks stock.** It was "InStock" for everything before, which could misstate availability.
  - Condition: `UsedCondition` only where the bike type or category says used / second hand.
  - Seller is linked to the shop (`#store`).
  - Images point at the API host (the final address, with no redirect).
- **Every page keeps exactly the same title, description, keywords and canonical as before.** Verified on 1,392 / 1,392 pages: 0 changes.

### 1.6 AI search optimisation

- New **FAQ page** at `/faq/`, with 12 questions:
  - **Sources:** every answer is taken only from the shop's own existing pages (source recorded per item in `frontend/src/data/faq.json`).
  - **Left out:** no prices, delivery terms or new claims.
  - **Links:** linked from the footer, the crawler homepage and the sitemap.
  - **Status:** **draft, awaiting your approval of the wording.**
  - **Markup:** `FAQPage` markup is included. Google no longer shows FAQ rich results, so this is for machines and AI answers, not for stars in Google.
- **`llms.txt`** now contains:
  - address and directions
  - parking
  - hours
  - contacts
  - all 12 FAQ answers
  - categories and info pages
- **Crawler access:** `robots.txt` is unchanged and allows all search and AI crawlers (`OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot`, `Bingbot`, `Googlebot`). `/admin` stays blocked.

### 1.7 Build safety

- `frontend/.env.production` (public values only: API URL and tracking IDs) is now tracked in git.
- Builds can no longer silently point at `localhost`. The build I had committed before Phase 2 did, and is now replaced.

---

## 2. Before-and-after SEO comparison (all 1,392 prerendered pages)

| Check | Before (commit 9160a05) | After (eabd49d) |
|---|---|---|
| Titles changed | — | **0** |
| Meta descriptions changed | — | **0** |
| Meta keywords changed | — | **0** |
| Canonical URLs changed | — | **0** |
| Pages with exactly one H1 | 1,392 | 1,392 |
| Crawler-readable text | 497,807 chars | **1,063,237 chars** |
| JSON-LD blocks | BikeStore 1,392, Product 1,246 | BikeStore 1,392, Product 1,246, **BreadcrumbList 1,373**, FAQPage 1 |
| Invalid JSON-LD | 0 | 0 |
| Product "InStock" claimed without stock tracking | all untracked products | **none** |
| Sitemap URLs | 1,392 | 1,393 (+ `/faq/`) |
| Scripts/iframes in prerendered body | — | 0 |

---

## 3. Updated URL mapping

`url-mapping.csv`: same 1,757 old URLs, column `status` renamed to `status_hint`.

**No mapping changes were made in Phase 2.** The final product URL mapping, the product metadata comparison and the missing-page redirects wait for the latest IONOS database export, as you instructed.

**Five URLs marked SAME_URL/SERVED in the audit actually return 404.** Their categories exist but are **hidden** in the database, so they are not published. Decide whether they should be visible again:
- `/chelsea-club/cat_188.html`
- `/our-bikes/bikes-by-brand/roux-bikes/cat_212.html`
- `/parts/sti-and-ergo-levers/cat_17.html`
- `/sti-and-ergo-levers/down-tube-band-on-shifters/cat_140.html`
- `/special-offers/special/cat_119.html`

---

## 4. Redirect and status testing

Test script: every one of the 1,757 old page URLs, 1,450 archived image URLs and 18 special cases, with redirects not followed. Status code, Location and X-Robots-Tag are recorded.

### Staging before Phase 2 (measured 8 Dec 2026)

| Old URLs | HTTP result |
|---|---|
| Expected to work (1,334) | 1,329 × 200, 5 × 404 (hidden categories, above) |
| Redirect prepared (75) | **404**, because the redirects were not deployed yet |
| Missing, no redirect (348) | 404 |
| 1,450 old image URLs | **200 but returning the app page, not the image** (soft 404) |

| Special case | Before |
|---|---|
| http → https | **FAIL** (200 on http) |
| Unknown URL | **FAIL** (200, soft 404) |
| /home.html, /index.html duplicates | **FAIL** (200) |
| Old skin image path | **FAIL** (200 app page) |
| Missing product id → 404 | pass |
| /, /faq/, /llms.txt, /sitemap.xml, /robots.txt, index.php routes, tellafriend, cart, admin | 200 (FAQ and llms.txt were only "200" because of the soft 404) |

### Staging after Phase 2 (commit `d39b5b8`, measured 8 Dec 2026)

Each page was checked for content (title and canonical match the expected page), not only for a 200 status.

| Old URLs | Result |
|---|---|
| Same URL (729) | 725 PASS (correct page), 4 × 404 (hidden categories 188, 212, 17, 140) |
| Served, canonical differs (605) | 604 PASS, 1 × 404 (hidden category 119) |
| Redirect prepared (75) | 72 × 301 → correct 200 page, **3 × 301 → 404** (target cat_217 is hidden). Full review: `redirect-review.csv` |
| Missing, no redirect (348) | 404, as intended (awaiting the latest IONOS database) |
| 1,450 old image URLs | 1,234 × 301 → real image on the API; **216 files missing** (list: `image-recovery-list.csv`) |

| Special case | After |
|---|---|
| http → https | PASS (301) |
| Unknown and nested-unknown URL | PASS (404) |
| /home.html, /index.html | PASS (301 → /) |
| Old skin image path | PASS (301) |
| Missing product id | PASS (404) |
| /, /faq/, /llms.txt, /sitemap.xml (1,393 URLs), /robots.txt | PASS (200, correct content) |
| index.php routes, tellafriend, search, cart, checkout, login, register, admin | PASS (200, app renders the right page) |
| X-Robots-Tag noindex on staging | PASS (every response) |

---

## 5. Google tracking verification

Verified locally with the production IDs in dry-run mode:

| Check | Result |
|---|---|
| Before consent | No tags initialised; `dataLayer` empty; no third-party scripts |
| After Accept | `consent default (denied)` → `consent update (granted)` → `config AW-1027098777` (once) |
| Navigation home → About Us → Our Bikes | Exactly 3 Ads page_views + 3 Pixel PageViews (one per page) |
| Sale conversion | 1 event: `send_to AW-1027098777/cnedCPDI7oAYEJmR4ekD`, value 129.99 GBP, transaction_id TEST-0001; the second call for the same order is blocked |
| Off-live-host | 0 Google/Facebook scripts loaded, 0 requests sent |

**On the live domain after the switch, verify with:** Google Tag Assistant, Meta Pixel Helper, Google Ads → Conversions (status "Recording"). These cannot be verified on staging by design.

---

## 6. Mobile performance results

Measured locally on the production build, with every API response delayed by 1.5 s to imitate a real network. The browser measures Cumulative Layout Shift (CLS); good is below 0.1.

| Page | Phone (375×812) before | Phone after | Desktop (1280×800) before | Desktop after |
|---|---|---|---|---|
| Homepage | **0.145** | **0** | 0 | 0.004 |
| Category (`cat_44`) | **0.642** | **0** | 0 | 0.004 |
| Product (`prod_1288`) | **0.642** | **0.006** | 0 | 0.004 |
| Info page (`info_5`) | **0.642** | **0** | 0 | 0.004 |

- **Desktop:** the earlier staging figure of 0.29 was measured with a cold cache, when the logo, banner and welcome image all loaded without reserved space. These now all have reserved sizes.
- **PageSpeed Insights:** a lab score from Google could not be taken today because the public API quota was exhausted. It should be run after deploy at pagespeed.web.dev.
- **Other improvements:**
  - 1-year caching for JS/CSS.
  - Lazy-loaded below-the-fold images.
  - Larger consent buttons (40 px tall).
- **Not done in this phase:** the 27 small tap targets in the existing menu and footer. They would need visible layout changes to the old design, which needs your approval first.

---

## 7. AI search optimisation report

| Area | Status |
|---|---|
| Crawlable content without JavaScript | ✅ Full text on all 1,392 pages + home + FAQ. |
| robots.txt | ✅ All AI search crawlers allowed. Training crawlers (GPTBot, ClaudeBot, Google-Extended) also allowed; that is your choice to change. |
| llms.txt | ✅ Generated, with FAQ answers. Deployed with this build. |
| Structured data | ✅ BikeStore (address, geo, hours, sameAs), Product, BreadcrumbList, FAQPage. |
| Consistent business facts (NAP) | ⚠️ Fixed three wrong phone numbers and the contact-page hours. **One open question:** the hours board image says "**Arch 1** Upper Walthamstow Road" while all text says "1 Upper Walthamstow Road". Use exactly what the Google Business Profile shows. |
| Reviews | ✅ Links to Google reviews only; no review/rating markup (Google ignores self-serving reviews on business pages). |
| Still to do (needs you) | Verify the site in **Bing Webmaster Tools** (used by ChatGPT and Copilot) after the switch; confirm the GBP name, address, phone and hours match the site exactly. |

---

## 8. Remaining issues and risks

| Severity | Issue | Next step |
|---|---|---|
| **Critical** | Database is from May 2024: 146 recently-live URLs missing, 546 renamed since | Waiting for the latest IONOS export (IONOS must fix the access-denied fault first) |
| **Critical** | Old site currently down (DB access) | IONOS support |
| High | 75 provisional redirects use my suggested targets | Review before Phase 3 |
| High | Google Ads conversion figures will drop after the switch (the old site counted every page view as a "sale") | Check bidding strategies in Google Ads before the switch |
| High | `react-router` security advisory: fix needs the v6 → v7 major upgrade | Separate, tested upgrade |
| Medium | Content conflicts on the old pages: Delivery page says "not delivering" but checkout offers £15 UK delivery; Cash for Bikes lists a second WhatsApp number (+44 7440 293974); repair speed says both "90%" and "99%" same day | You decide which is correct |
| Medium | Cycle Scheme page text appears copied from Cyclescheme's own site (duplicate content) | Consider rewriting in your own words; not removed |
| Medium | Booking modal prices (£40/£60/£80) vs Service A product (£45) | Confirm the correct prices |
| Medium | 5 hidden categories return 404 (list in §3) | Unhide or redirect |
| Medium | Footer "Cycle Security Pledge" links to info_114, which redirects to the homepage (page missing from the May 2024 data) | Should resolve with the new DB |
| Medium | FAQ wording is a draft | Your approval |
| Low | GA4 not set up (none exists) | Create a property if wanted |
| Low | 27 small tap targets on mobile (old design) | Optional design change |
| Low | CubeCart `index.php` "Access Denied" guard files in image folders | Harmless; can be removed later |

**Nothing in Phase 3 (domain switch) has started.**
