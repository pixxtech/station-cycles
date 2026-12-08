# Station Bicycles — Phase 1 Migration Audit (read-only)

**Date:** 8 December 2026
**Scope:** old PHP site (CubeCart 4, `stationbicycles.co.uk`, IONOS shared hosting) → new MERN site (staging `new.stationbicycles.co.uk` + `api.stationbicycles.co.uk`, HAW cPanel/LiteSpeed, MongoDB Atlas `station_bicycles`).
**Status:** Audit only. Nothing has been changed on the old live site, DNS, or production. Local code changes prepared in an earlier turn are listed in §12 as *prepared, awaiting approval* — not committed, not deployed.

Attached data files (same folder):
- `url-mapping.csv` — every one of the 1,757 old page URLs found in the Internet Archive, with its new URL, status, redirect target and priority.
- `metadata-comparison.csv` — archived title/description/keywords vs the new prerendered page, for a 49-page sample.

Severity key: **Critical** = will lose rankings/revenue/data if not fixed before the domain switch · **High** = fix before switch if at all possible · **Medium** = fix soon after · **Low** = improvement.

---

## Executive summary

The new site reproduces the old URL scheme (`/…/cat_N.html`, `prod_N.html`, `info_N.html`, `index.php?_a=…`), titles and meta **exactly for every page that existed in the May 2024 database dump**. The core migration design is sound.

But it is **not ready for the domain switch**, for four reasons:

1. **The data is 2½ years old.** The old site kept changing after May 2024. 954 of the 1,757 known old URLs are either missing from the new site (423) or have been renamed/re-parented since (605). The newest database (IONOS `dbs12930163`) can't be read because of an IONOS access-denied fault. **This is the single biggest risk.**
2. **No tracking at all on the new site.** The old site runs GTM-W3N8K7T, Google Ads AW-1027098777, two Universal Analytics IDs and Facebook Pixel 881807249456041. The new site has none.
3. **Staging behaviour that would hurt SEO on production:** unknown URLs return 200 (soft 404), http is not forced to https, `llms.txt` and the image redirects are not deployed.
4. **DNS for the main domain also carries email (IONOS MX/SPF), the blog and autodiscover.** A careless switch would break email.

None of these are blockers in principle. All have clear fixes (§12). **No guarantee can be given that rankings or AI recommendations will stay unchanged** — the aim is to remove every avoidable risk.

---

## 1. Old PHP site audit

| Item | Finding |
|---|---|
| Platform | CubeCart 4 on IONOS shared hosting (PHP 5.6, `infong557.clienthosting.eu`). |
| Live status | **Currently failing**: `Access denied for user 'dbu5401793'` — the site cannot reach its database. Google may already be seeing errors (check Search Console → Pages / Crawl stats). |
| URL scheme | SEF URLs: `/{category path}/cat_N.html`, `/{cat path}/{product}/prod_N.html`, `/{title}/info_N.html`, plus `index.php?_a=…` (viewCat, viewProd, viewDoc, contactUs, viewmap, giftCert, login/register). |
| Size (Internet Archive, all years) | **1,757 unique pages**: 235 categories, 1,503 products, 19 info pages. Plus ~4,000 `index.php` login/register/session URLs (no SEO value) and 1,634 image URLs. |
| Title pattern | Titles end in “ - Station Bicyles” (sic) on pages archived after the May 2024 dump — the site-level suffix was added later. |
| Tracking | GTM-W3N8K7T, Google Ads AW-1027098777, UA-53700635-1, UA-97015441-1 (UA is retired by Google — no longer collecting), FB Pixel 881807249456041. |
| Verification tags | `google-site-verification`, Pinterest `p:domain_verify`, `facebook-domain-verification` — all three copied to the new site (prepared). |
| Reviews | `info_112` “Customer Review” page embeds a POWR iframe widget (still works). |
| Database | Latest IONOS DB `dbs12930163` (MariaDB 10.6, 0.32 GB, 7-day backups) — **inaccessible** (IONOS-side fault, phpMyAdmin also denied). Last good export available to us: `db385792817` dump from **May 2024**. |

## 2. New MERN site audit

| Area | Finding | Severity |
|---|---|---|
| URL compatibility | `.htaccess` maps any old prefix of `cat_/prod_/info_N.html` (and `.php`) to the prerendered page; `index.php?_a=` routes handled by the SPA. | OK |
| Prerendering | 1,392 static HTML pages with title, meta, canonical, content and links, so crawlers that don't run JavaScript see real content. | OK |
| Canonicals / sitemap | Canonicals point to `https://www.stationbicycles.co.uk/…`; sitemap has 1,392 www URLs. Correct for after the switch. | OK |
| Soft 404 | Unknown URL → **200 + SPA shell**. Google treats these as soft 404s; on a domain with many dead URLs this wastes crawl budget and can index junk. | **High** |
| Missing product IDs | Return LiteSpeed's generic 404 page (correct status, but no site navigation). | Medium |
| HTTPS | Staging serves http without redirecting to https. | **High** (fix prepared) |
| Image URLs | Old `/images/uploads/...` on the frontend return the SPA with 200 instead of the image. | **High** (fix prepared) |
| `llms.txt` | Not deployed. | Medium (prepared) |
| Tracking | None. | **Critical** |
| Performance (desktop, staging) | 540 KB, 41 requests, TTFB ~0.5 s, **CLS 0.29 (poor; target < 0.1)**, no image lazy-loading, 4 images with poor alt text. | **High** (CLS) |
| Mobile | No horizontal overflow; 27 tap targets smaller than recommended. | Medium |
| Content inconsistency | Booking modal shows service prices £40/£60/£80, but the “Service A” product page says £45. Business needs to confirm the correct price — I will not guess. | Medium |
| Admin | 401s/0 counts fixed earlier (permissions handling); `armghan` and `mahnaz` have **no permissions**; `ahmad@camdencycles.co.uk` is a super-admin on Station. | Medium (review) |
| Reviews collection in Mongo | 117 reviews imported, only 14 approved, most are spam. | Medium |

## 3. SEO comparison

| Signal | Old | New | Verdict |
|---|---|---|---|
| URLs (pre-May-2024 pages) | — | identical | ✅ |
| Title/description/keywords (dump pages) | — | identical to DB values | ✅ |
| Titles of pages changed after May 2024 | e.g. “New Bicycles by Brand - Tiger - Station Bicyles” | “Our Bikes - Bikes by Brand - Tiger Cycles” | ❌ data gap |
| Canonical | none / mixed | www + https | ✅ improvement |
| Structured data | none found | BikeStore JSON-LD (address, geo, hours, sameAs) + Product JSON-LD | ✅ improvement |
| robots.txt | CubeCart default | same rules + `Disallow: /admin` + Sitemap | ✅ |
| Analytics / Ads / Pixel | yes | **no** | ❌ Critical |
| Internal links | server-rendered nav | prerendered nav + category/product links | ✅ |
| Speed / CLS | not measurable (site down) | CLS 0.29 | ⚠️ |

## 4. URL comparison (`url-mapping.csv`)

Of the 1,757 old page URLs (“recent” = still seen by the Internet Archive after May 2024, i.e. probably still live and ranking):

| Status | Recent | Older | Total | What it means |
|---|---:|---:|---:|---|
| `SAME_URL` | 214 | 515 | 729 | Identical URL served with matching content. |
| `SERVED_CANONICAL_DIFFERS` | 546 | 59 | 605 | The ID exists and is served, but the category path/slug changed after May 2024, so the canonical URL differs. Still reachable (200), no ranking loss from the URL itself, but title/content may be out of date. |
| `MISSING_REDIRECT_PREPARED` | 62 | 13 | 75 | ID not in the new DB; a 301 to the closest equivalent is prepared (`legacyRedirects.json`). |
| `MISSING_NO_REDIRECT` | **146** | 202 | 348 | ID not in the new DB and no redirect — **would 404**. The 146 recent ones are **Critical**. |

**Root cause of almost all of the gap:** products/categories created or renamed on the old site after May 2024. The fix is the latest DB export, not 348 hand-made redirects.

## 5. Missing pages

- **146 recently-live pages** with no new equivalent (Critical) and **202 older ones** (High/Medium; many may already be dead on the old site). See `priority` column in the CSV.
- **75 pages** with prepared 301s — e.g. `prod_1937 → /electric-bikes-e-bikes-range-/cat_182.html`, `info_111 → /customer-review/info_112.html`. These targets are **my suggested mappings** and need your review.
- `index.php?_a=login/register/…` (~4,000 archive URLs): no SEO value; they should keep working through the SPA or 301 to home. No action needed beyond that.

## 6. Metadata comparison (`metadata-comparison.csv`, 49-page sample)

- Description: **47/49 match**. Keywords: **47/49 match**.
- Titles: **16/49 match.** All 33 mismatches are pages archived **after** May 2024:
  - the later “ - Station Bicyles” suffix is missing (e.g. `cat_60` “Parts - Saddles - Station Bicyles” vs new “Accessories - Saddles”);
  - categories were renamed/moved (`Our Bikes → New Bicycles by Brand`, `Bikes by type → New Bicycles by Type`, `Claudbutler → Claude Butler`, etc.).
- One archived title was “429 Too Many Requests” (archive artefact, ignore).
- **Conclusion:** the title logic is correct; the input data is stale. The latest DB fixes this too.

## 7. Google review integration requirements

| Option | How it works | Pros | Cons |
|---|---|---|---|
| **A. Links + honest text (prepared)** | “Write a Google review” and “Read our Google reviews” buttons on `info_112`, using the GBP *Ask for reviews* short link. | Free, compliant, no keys. | Shows no review text on the page. |
| **B. Google Places API (New)** | Place Details with `reviews` field. | Official; real reviews. | **Max 5 reviews**, chosen by Google; author name/photo/link must be shown next to each review, plus Google attribution; **review text must not be cached/stored long-term** (only the Place ID); needs a Google Cloud API key with billing. |
| **C. Business Profile API** | Owner OAuth reads all reviews. | All reviews, can reply. | Needs API-access approval from Google (developers report weeks of wait, and v4 reviews may need separate access); OAuth token handling on our server. |
| **D. Keep the POWR widget** | Existing iframe. | Already there. | Third-party script, slower, separate from Google. |

**Rules I will follow:**
- No fake, edited or selected-to-mislead reviews; no invented rating or count.
- **No `AggregateRating`/`Review` schema on the shop/LocalBusiness pages.** Google treats reviews of a business shown on its own site (even via a widget) as “self-serving” and won't show stars for them. Adding them gains nothing and risks looking manipulative.
- Google reviews are labelled as Google reviews, with a link to the Google listing.
- The existing Google Business Profile is kept. After the switch, only its **website URL** needs checking (it should be `https://www.stationbicycles.co.uk/`). Reviews belong to the profile, not the website, so **changing the website does not remove reviews.**

**Recommendation:** A now (needs only the GBP “Ask for reviews” link from you); B later, if you want review text on the page and accept a Google Cloud billing account.

## 8. AI search optimisation audit (ChatGPT / Claude / Gemini / Perplexity / Copilot)

There is no way to “submit” a site to AI assistants and no guarantee of being recommended. What helps is being crawlable by their search bots, consistent business facts across the web, and clear factual pages.

| Item | Status | Action |
|---|---|---|
| robots.txt allows AI **search** bots | Yes — `User-agent: *` allows all. | Keep. Do **not** block `OAI-SearchBot` (ChatGPT search), `Claude-SearchBot` / `Claude-User` (Claude), `PerplexityBot`, `Bingbot` (also feeds ChatGPT/Copilot) or `Googlebot` (Gemini/AI Overviews). |
| Training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`) | Allowed. | Your choice. Blocking them stops training use but does not stop appearing in AI search answers. |
| Server-rendered content | Prerendered HTML for all 1,392 pages + home. | ✅ (most AI fetchers don't run JavaScript). |
| `llms.txt` | Generated, not deployed. | Deploy (low cost; adoption by AI vendors is not confirmed). |
| Business facts (NAP) | One source (`config/business.js`) used for JSON-LD, footer, llms.txt. | ✅. Must match the Google Business Profile, Bing Places, Apple Maps, Yelp, Facebook exactly. |
| Entity signals | `sameAs` to FB, Twitter, Instagram, Threads, TikTok, YouTube, blog. | ✅ |
| FAQ content | None. | Add a real FAQ page (hours, services, repair turnaround, cycle-to-work, second-hand bikes). **FAQ rich results are no longer shown by Google**, so this is for people and AI answers, not for stars in search. |
| Bing Webmaster Tools | Unknown. | Verify the site and submit the sitemap (ChatGPT and Copilot rely partly on Bing's index). |

## 9. Hosting compatibility audit (HAW)

Confirmed: the cPanel account `leabridg` serves `new.` and `api.` subdomains; AutoSSL (Let's Encrypt) is active; Node app runs (API healthy, CORS correct); `.htaccess` rewrite works on LiteSpeed.

**Needs confirmation from HAW.Company before the switch:**
1. Can `stationbicycles.co.uk` + `www` be added to the `leabridg` account (addon domain or parked) with its own document root?
2. Will AutoSSL issue a certificate for `stationbicycles.co.uk` + `www` once DNS points to them (and can they issue it before the cut-over, e.g. via DNS validation, to avoid an https gap)?
3. Node.js version, memory/CPU/process limits, and whether the app auto-restarts after a crash or server reboot (Passenger).
4. Backup schedule and retention for files (MongoDB Atlas backups are separate — check the Atlas tier).
5. Are `.htaccess` `RewriteRule` 301s and `X-Forwarded-Proto` behaving the same on the main domain as on subdomains?
6. Cron availability (for future sitemap/llms.txt regeneration).

IONOS is **shared PHP hosting**; it is not suitable for this Node.js app. Keep IONOS only for the domain registration, DNS and email.

## 10. Database & security audit

| Finding | Severity |
|---|---|
| Latest old DB inaccessible (IONOS fault); only a May 2024 dump is available. | **Critical** |
| Old site's `global.inc.php` username was changed during troubleshooting — should be reverted to `dbu5401793`. | High |
| Passwords were shown in screenshots during troubleshooting — change them (IONOS DB, any admin accounts) once the site is stable. | High |
| Local `.env` `JWT_SECRET` is the Edgware value — production must use a unique secret. | High |
| `react-router` high-severity advisory (fix available). | Medium |
| Super-admin `ahmad@camdencycles.co.uk` on Station; `armghan`/`mahnaz` with no permissions. | Medium (confirm intended) |
| No secrets in git history; Helmet, CSP, HSTS, auth rate limiter present. | OK |
| `backend/public/uploads` (58 MB) is not in git — must be uploaded manually and backed up separately. | Medium |

## 11. Critical risks (summary)

| # | Risk | Severity |
|---|---|---|
| 1 | Stale data: 146 recently-live URLs would 404, 546 have outdated titles/paths. | Critical |
| 2 | No GTM/Ads/Analytics/Pixel → lost conversion tracking and Ads optimisation from day one. | Critical |
| 3 | DNS switch done by replacing the whole zone → email (MX/SPF), blog and autodiscover break. | Critical |
| 4 | Old site currently down (DB access) — rankings may already be degrading; the longer it stays down, the more urgent the switch, but switching with stale data causes risk 1. | Critical |
| 5 | Soft 404s on unknown URLs. | High |
| 6 | No forced https / no SSL ready on the main domain at cut-over. | High |
| 7 | CLS 0.29. | High |
| 8 | Prepared redirect targets are guesses that need human review. | High |
| 9 | Google Search Console property and Business Profile website URL not re-checked after switch. | High |

## 12. Recommended solutions (Phase 2+ — awaiting your approval)

**Already prepared locally (uncommitted, not deployed):**
- `.htaccess`: non-www→www and http→https 301s; old image paths → API 301; old skin images → `/styleImages`; 75 legacy 301s.
- `prerenderStatic.js`: richer prerendered pages (sub-categories, products, address, review links), `home.html`, `llms.txt`.
- `index.html`: Google/Pinterest/Facebook verification tags; full BikeStore JSON-LD.
- Store-hours card, footer links, site-map page, search route, Google review panel on `info_112`.
- Admin dashboard error handling.
- `DEPLOYMENT.md` domain-switch checklist.

**Proposed order:**
1. **Get the latest DB** (you → IONOS support to fix the access-denied fault and export `dbs12930163`). Re-run the import and the SEO map. Re-check the URL CSV — expected to remove most of the 954 gaps. *(Critical)*
2. Add **tracking parity**: install the existing GTM-W3N8K7T container only (Ads/Pixel go through GTM or are added once — no duplicates); add GA4 if not already in GTM. *(Critical)* I need you to confirm what is inside GTM.
3. Fix **soft 404s**: return real 404 for unknown paths (server-side list of valid SPA routes), with site navigation. *(High)*
4. Review and finalise the **redirect list** for whatever is still missing after step 1. *(High)*
5. Fix **CLS** (reserve image/banner sizes), lazy-load images, fix alt text. *(High)*
6. **Google reviews** Option A on `info_112` (needs the GBP review link). *(Medium)*
7. FAQ page, Bing Webmaster Tools, NAP consistency check. *(Medium)*
8. Commit, deploy to **staging only**, run the full test (every URL in the CSV, status code + title), and report. *(required before switch)*
9. **Domain switch plan** (only with your approval): lower TTL; copy the **full** IONOS DNS zone; change only `@` and `www` A records to HAW; keep MX, SPF, autodiscover, blog untouched; SSL issued first; old IONOS site and DB kept untouched as rollback (rollback = point `@`/`www` back to 217.160.0.79, TTL 300 → ~5 min).
10. **Post-switch monitoring:** 24 h (status codes, SSL, email, forms, tracking firing), 7 d (Search Console coverage, 404 report, crawl stats), 30 d (traffic and rankings vs baseline, GBP insights), 90 d (final comparison; only then discuss retiring the old IONOS hosting).

**Needed from you:**
- Approval to start Phase 2.
- The latest IONOS DB export (after IONOS fixes access).
- The Google Business Profile “Ask for reviews” link.
- Confirmation of the GTM container contents / which tracking must continue.
- Answers from HAW to §9.
- The correct service price (£40 vs £45).

---

### Sources consulted
- Google Places API policies (reviews, attribution, caching): https://developers.google.com/maps/documentation/places/web-service/policies
- Business Profile API reviews: https://developers.google.com/my-business/content/review-data
- Google on self-serving review snippets (2019): https://developers.google.com/search/blog/2019/09/making-review-rich-results-more-helpful
- Google FAQ structured data (rich results no longer shown): https://developers.google.com/search/docs/appearance/structured-data/faqpage
- OpenAI crawlers: https://developers.openai.com/api/docs/bots
- Anthropic crawlers: https://support.claude.com/en/articles/8896518
