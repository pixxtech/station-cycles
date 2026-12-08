# Tracking inventory: old PHP site vs new site

Inspected on 8 December 2026, read-only. Sources:
- **Archived old site:** Internet Archive copies of the homepage and `/special-offers/cat_44.html` from 2026, raw HTML.
- **Live GTM container:** the published container, fetched from `googletagmanager.com/gtm.js?id=GTM-W3N8K7T`.

## What the old site had

| Tag | ID | How it was installed | Status today |
|---|---|---|---|
| Google Tag Manager | GTM-W3N8K7T | Head snippet plus noscript iframe | **The published container is empty**: no tags, triggers or rules, only built-in variables. It loads but does nothing. |
| Google Ads (gtag.js) | AW-1027098777 | `gtag('config', 'AW-1027098777')` on every page | Active: remarketing and page views. |
| Google Ads conversion "Website sale" | AW-1027098777/cnedCPDI7oAYEJmR4ekD | Event snippet hard-coded in the page template | **Misconfigured.** It fires on **every page view**, with `transaction_id: ''` and no value. In Google Ads, any page visit counts as a "sale", so conversion figures from the old site are inflated. |
| Meta (Facebook) Pixel | 881807249456041 | Base code, `fbq('track','PageView')` | Active: page views only. |
| Universal Analytics | UA-53700635-1 | analytics.js | **Dead.** Google stopped processing UA data in July 2023. |
| Universal Analytics (legacy ga.js) | UA-97015441-1 | `_gat._getTracker` | **Dead** (ga.js is obsolete). |
| Google Analytics 4 | none found | none | The old site has **no working analytics at all**. |
| Domain verification | google-site-verification, Pinterest p:domain_verify, facebook-domain-verification | Meta tags | Copied unchanged to the new site. |
| Cookie consent | none | none | No consent banner (UK PECR / UK GDPR require consent for advertising cookies). |

## What the new site does (staging build)

Code: `frontend/src/utils/tracking.js`, `frontend/src/components/CookieConsent.jsx`. IDs are set in `frontend/.env.production`.

| Item | Behaviour | Duplicate check |
|---|---|---|
| GTM-W3N8K7T | Loaded once after consent (empty container, kept so the owner can add tags in GTM later) | Loaded once. Ads and Pixel are **not** also put inside GTM. |
| AW-1027098777 | `config` once with `send_page_view:false`, then exactly one `page_view` per page, including in-app navigation | Verified: one config and one page_view per route |
| Website sale conversion | Fires **only** on the order confirmation, with the real order number as `transaction_id`, the order total as `value`, currency GBP. Only once per order (browser-side de-duplication, and Google Ads de-duplicates by transaction ID). | Verified: a second call for the same order is blocked |
| Meta Pixel 881807249456041 | `init` once, one `PageView` per page | Verified |
| GA4 | Supported (`VITE_GA4_ID`) but **left empty**. No property exists and none was created. | n/a |
| UA IDs | Not carried over (retired) | n/a |
| Consent | Bottom bar with Accept and Reject; Google Consent Mode v2. Nothing that sets cookies loads before Accept. | n/a |
| Staging safety | Tags run only on `www.stationbicycles.co.uk` / `stationbicycles.co.uk`. On staging and local the calls go to `window.__trackingLog` and the console only; no script is loaded and no data is sent. | Verified on localhost: 0 third-party scripts |

## Decisions for the owner

1. **Conversion behaviour change:** the new site counts a sale only when an order is placed. Ads reports will show far fewer, but real, conversions after the switch. If any Google Ads campaign uses automated bidding on this conversion, review it before the switch. Bidding currently optimises for "page views counted as sales".
2. **GA4:** create a GA4 property if you want visitor analytics, then give me the `G-…` ID. No ID will be invented.
3. **Consent:** visitors who click Reject are not tracked, so measured traffic will be lower than the old site's untracked-consent numbers. This is required for UK compliance.
4. **GTM:** the container is empty. If someone manages tags in GTM elsewhere, such as in an unpublished workspace, confirm before anything else is added there, so Ads and Pixel are not double-installed.
