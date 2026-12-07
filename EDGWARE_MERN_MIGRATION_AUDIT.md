# Edgware Cycles PHP-to-MERN Migration Audit

**Audit date:** 2 December 2026
**Reference:** `D:\Web development\edgware\edgware`
**Migration:** `D:\Web development\Edgware-Cycles`

## Audit scope and evidence

The audit inventoried both trees, traced the main PHP storefront flows and the PHP admin module/navigation structure, and inspected the MERN pages, routes, models, and import scripts. The PHP tree contains 898 PHP files, 182 CSS files and 516 JavaScript files, including third-party and archived code; the MERN app has 16 frontend source files and 19 backend JavaScript files. The audit focused on live modules and entry points rather than line-by-line review of bundled libraries, backups, or every legacy file.

Read-only checks were made against the already-running MERN API and the public storefront. The API health check and public catalogue endpoints responded successfully; the database returned 1,049 products, 6 root categories, 3 banners and 18 documents. The admin stats endpoint returned `401` without authentication, as expected. No admin credentials were used, no write APIs were called, and neither import/update script was run. Therefore, database-backed CRUD workflows and authenticated admin screens are assessed from source, not claimed as runtime-verified.

The frontend production build succeeded and all 19 backend JavaScript files passed `node --check`. Browser checks covered the homepage, category, product, search, contact and populated-cart pages at 1920, 1440, 1366, 768, 390 and 360 CSS pixels. No authenticated admin session was available for equivalent browser checks.

## Follow-up implementation status — 2 December 2026

The detailed comparisons below preserve the original baseline findings from 1 December and are not all current. This follow-up resolves several of those findings but does **not** certify full migration parity:

- Added the legacy used-bike category aliases, public hidden-category handling, placeholder-product filtering, price/stock filters, product-code sorting and sale-price filtering for special searches. The homepage retains the PHP category-44 offer selection.
- Expanded imported product/category/page fields, made SQL import read-only by default, and required both `--apply` and `--replace-existing-data` for its destructive full replacement. Banner updates now upsert instead of deleting all banners.
- Added admin CRUD for CMS pages and banners, customer editing/deletion, inquiry and newsletter management, admin account creation/removal, stronger request validation, and visible admin/store errors. New reviews are pending moderation by default.
- Added customer profile/address editing and improved account order-history errors; improved mobile category/cart layouts and touch-expandable sidebar navigation.
- Removed credential values from the tracked `backend/.env.example`. Rotate any previously exposed Cloudinary secret; a later commit cannot remove it from Git history.
- Verification on this follow-up: backend tests pass (10/10); backend JavaScript syntax checks pass; frontend production build passes; SQL importer dry run reports 155 categories, 1,049 products, 315 gallery rows, 18 pages, 46 banners and 114 reviews without connecting to MongoDB or changing data. A browser check at 1920, 1440, 1366, 768, 390 and 360 px found no horizontal overflow on the login view, and the mobile navigation opened. The API was not running for this browser check, so live catalogue/admin workflows were not verified.
- Still not implemented or verified: real checkout/payment processing (intentionally out of scope), legacy product-option assignments, per-module admin permissions, FAQ/gallery/settings/reporting parity, password recovery/email sending, staging CRUD against MongoDB, uploaded Cloudinary image completion, and authenticated admin/mobile visual checks.

The baseline tables and findings in sections B–I should be read with this update in mind. In particular, do not use the historical `45%` estimate below as a current score.

## A. Executive Summary

The migration has a substantial working foundation and several baseline defects have been fixed, but it is **not yet feature-complete or ready to replace the PHP production site**. Core remaining gaps include checkout/payment processing (intentionally excluded by the current instruction), product-option assignment data, PHP admin modules such as permissions/settings/FAQ/gallery/reports, password recovery/email workflows, and end-to-end staging verification.

The previous `45%` estimate is historical only and has not been recalculated. Do not cut over production until the remaining required workflows are explicitly scoped and tested against a staging database and representative catalogue data.

## B. Public Website Comparison

| Feature | Original PHP | MERN status | Missing work |
|---|---|---|---|
| Homepage | Editable homepage copy, banner modules, New Bikes category children, Accessories and a dedicated special-offers category (`includes/content/index.inc.php`). | Main structure, banners, category cards, top sellers and footer render. API read verified. | Homepage copy and key links are hard-coded. PHP selects offers from category 44; MERN selects `showFeatured` and its `special=true` query returns two records both named `Product`. Restore the actual offer rule and filter placeholders. |
| Header/navigation | Legacy menu, category tree, search, account/cart links and configurable information links. | Static menu plus mobile toggle and search; sidebar category list comes from API. | Menu/data is not managed in admin; no header dropdown parity. `/category/used-bikes` is linked from the header/footer but the migrated category slug is `used-bikes-210`; verified API lookup of the linked slug returns 404. Use the actual category id/slug or resolve aliases. |
| Sidebar/categories | PHP category hierarchy, hidden/empty-category handling and hover submenus. | API provides category tree; frontend renders root and one child level. | Deeper levels are omitted from the sidebar; submenu CSS is hover-only, so touch users cannot reliably open it. Direct API category lookup does not exclude hidden categories. |
| Category/product listings | Category hierarchy, products, prices, stock state, sort order, pagination, full-text search and optional price/stock/category filters. | Category and search pages, sort choices, pagination and legacy numeric URL matching exist. New Bikes category 45 read returned 436 products. | No price range, in-stock, multi-category or facet filters; no `productCode`/description sort parity; category route can overflow on mobile. Legacy search SEO URLs and some old query routes are not resolved. |
| Brands, new/used/electric/kids bikes, parts and accessories | These are represented by legacy category records and the PHP category/product workflows; products also carry `bike_type`. | The category system can serve these where categories were imported. Product model has a free-text `brand` and `bikeType`. | No dedicated brand model, brand browse/search API or admin brand workflow. Verify complete taxonomy and every old category URL; do not infer a separate brand module from the `brand` text field. |
| Product detail | Product identity/code, category breadcrumb, images, options, price/sale, stock/purchasability, reviews, tell-a-friend and SEO. See `includes/content/viewProd.inc.php`. | Product pages, gallery display, breadcrumbs, sale calculation, custom specifications, related items, review form and legacy `prod_ID.html` resolver exist. | Imported option/variant data is not mapped. There is no selectable option or option-price checkout handling. The page ignores `purchasable`; the order API does not reject disabled, unpurchasable or unavailable products. Review moderation/security parity is incomplete. |
| Product image gallery | Main image plus `CubeCart_img_idx` gallery and generated thumbnails. | Import script maps extra image records to `galleryImages`; product page displays thumbnails/lightbox. | Admin can upload/edit only the primary image; gallery images cannot be managed in the admin UI. Verify every legacy image path after full import. |
| Search | PHP full-text search plus category, stock and price filters, result sorting and legacy search URLs. | Name/code/description regex query, sorting and pagination are implemented. | No filters/facets or category-scoped search; full-text relevance is absent. `/search_<term>.html` compatibility was not found. |
| Cart and checkout | Session cart supports quantity updates, remove/empty, product-code add, coupons, delivery address, shipping methods, taxes, and staged checkout/payment hand-off (`includes/content/cart.inc.php`, `gateway.inc.php`). | Local-storage cart, quantity/remove, order submission, collection or flat-rate delivery and order confirmation work at a basic level. | No coupons, product-code add, tax calculation, configurable shipping rates/carriers, payment gateway hand-off or equivalent multi-step checkout. Cart/checkout data is client-controlled and is not reserved against current stock. |
| Payment/shipping integrations | PHP includes PayPal/PayPal Pro and Google Checkout modules, plus multiple shipping calculators (Royal Mail, UPS, etc.) and configured tax/geo/currency behavior. | Checkout accepts “Pay on Collection”, “Card / Online” and “Bank Transfer” as labels; order API stores those labels. | No payment processor integration, payment status/transaction reconciliation, carrier quotes, tax engine or settings migration. A selected “Card / Online” option does not charge a card. |
| Accounts/orders | Register/login, profile/password recovery/change, order history and order detail flows. | Register/login and account order list exist; JWT auth is implemented. | Forgot/change password and profile/address editing are missing. No customer-facing order detail route. Legacy accounts/orders are not imported by the importer. |
| Reviews | Review form validation, email validation, anti-flood/reCAPTCHA options, abusive-content handling and admin approval queue. | Public submission and admin approve/hide/delete endpoints exist. | Email is optional, no spam/flood controls; `Review` schema defaults `approved` to `true`, unlike the PHP admin's pending-review queue. Require moderation before publication and validate content. |
| Contact, newsletter, service | PHP contact, newsletter, FAQ, tell-a-friend and document workflows. | Contact, newsletter subscription and service booking APIs/UI exist. | Contact records only contribute to a count; there is no admin inbox/reply/close workflow. Newsletter has no admin management/export. FAQ and tell-a-friend are absent. Service booking is a MERN addition, not a demonstrated PHP parity feature. |
| Informational pages | Editable CMS documents, FAQ, sitemap, map, refund policy, gift certificate and account help flows. | CMS document read and contact pages exist; 18 migrated documents were returned by API. | Missing FAQ, dedicated sitemap page, map, gift certificate, password help, tell-a-friend and several PHP actions. The footer “Sitemap” points to `/search`, not a sitemap view. Some page links need slug-by-slug verification. |
| Footer and overlays | Legacy footer content, social/contact links and store promos. | Most content structure and artwork are present; booking/WhatsApp/contact overlays added. | Several values/links are hard-coded rather than managed; mobile overlays and service modal still need touch/usability checks. |

## C. Admin Dashboard Comparison

### PHP modules found

The PHP admin navigation and source tree include dashboard, products/options/languages/videos/import/export/extra categories/images/coupons/gift certificates, categories/languages, customers/email, orders/order builder/print/transaction logs, reviews, CMS/home/docs/languages, FAQs, gallery, file manager, settings (general, tax/rates, geo, currency, shipping, banners/logo/SEO/stock), shipping and gateway modules, reports/statistics, administrators/permissions/password/sessions/logs, and maintenance (database, backups, SQL, rebuild and thumbnails). The dashboard also surfaces recent orders, pending reviews and low-stock products.

### MERN module status

| Admin module | Status | Findings |
|---|---|---|
| Login/authentication | Partial | Admin APIs use JWT plus a database role check. Public registration is customer-only. No admin-user management UI/API, sub-admin permissions, audit log, session view, lockout controls or password reset workflow. Runtime admin login was not tested. |
| Dashboard/statistics | Partial | `/admin/stats` counts products, categories, orders, bookings and messages. No sales/revenue, low stock, recent orders/reviews, conversion, search, traffic or date-range reporting. |
| Products | Partial | UI/API support create, edit, delete, name search and pagination, plus basic price, sale, stock, category, brand string, condition/type, image and custom specification fields. Missing legacy product fields, option/variant assignments, language, videos, multiple category controls, bulk price operations, SEO keywords and robust validation. Product list UI only loads the first 30. |
| Categories | Partial | Basic create/edit/delete, parent, priority, image and description. No language variants, SEO keywords, extra images, visibility checks on direct reads, or safe child/product deletion behavior. |
| Brands | Missing as a dedicated module | A product `brand` string exists but there is no brand CRUD, brand index or public brand listing. Category-based brand taxonomy can still work if imported. |
| Images/file manager | Partial | Admin-only single-image upload exists, with 8 MB size limit. No file browser, delete/rename/resize/thumbnail management or product gallery editor. Upload does not validate file content/type. |
| Stock | Partial | Product stock and `useStockLevel` fields exist. No dedicated stock queue, low-stock alerts/report, stock adjustment history or automatic decrement/reservation when an order is placed. |
| Prices | Partial | Basic product price/sale-price editing exists. No bulk updates, sale rules, currency/tax configuration or coupon pricing. |
| Orders | Partial | List and status patch exist. No detail/edit/print/order builder, payment/transaction logs, filters/pagination, customer notifications, or validation of state transitions. Status update endpoint does not return 404 for an unknown order. |
| Customers | Read-only partial | Customer listing exists, but no edit/delete, order drill-down, email campaign, customer export or customer migration. |
| Reviews | Partial | List, approve/hide and delete endpoints/UI exist. No moderation queue filters, spam tooling or reliable pending-by-default flow. |
| Website content/documents | Read-only partial | UI only lists pages. A `PUT /docs/:id` endpoint exists but the UI has no editor/save control; no create/delete, ordering or language UI. |
| Banners | API partial; UI missing | Backend lists, creates and deletes banners. Admin UI has no banner tab, edit/activation/reordering controls or image picker. The legacy banner links/settings are not managed. |
| Menus/navigation | Missing | No admin menu editor or dynamic navigation configuration. |
| FAQs/gallery | Missing | No FAQ management API/UI or legacy product/gallery category administration. |
| SEO/site configuration | Missing | No admin settings for meta/SEF rules, canonical policy, logos, site configuration, taxes, currencies, countries/zones or delivery rules. |
| Coupons/gift certificates | Missing | No migrated model, API or UI. |
| Reports/statistics | Missing beyond counts | No sales by day/month/year, product sales/views, search reports, review reports, registered users or profitable-customer reports. |
| Shipping/payment modules | Missing | No provider configuration or gateway administration. |
| Admin users/permissions/logs | Missing | MERN has a single `customer`/`admin` role, not PHP per-module read/write/edit permissions, sessions or admin logs. |
| Maintenance/import/export | Missing / unsafe scripts | No production-safe admin workflow for backup, restore, rebuild, thumbnails, import or export. Existing scripts have destructive behavior (see section H). |
| Inquiries/newsletter | Incomplete | Stats count contact messages, but there is no message list, status/reply API or subscriber management/export. |

`AdminPage.jsx` silently swallows errors in `loadData()`. Save/delete and status controls do not consistently show pending/error/success states, so a failed request can look like a completed or empty module. The dashboard is rendered inside the storefront `Layout` (public sidebar/footer/overlays) rather than the separate PHP admin shell.

## D. Backend and Database

### Verified

- MongoDB connection is configured in `backend/src/config/db.js`; the already-running API returned successful health and public reads.
- Public API coverage exists for homepage, categories, products/search, product detail, documents, reviews, contact, newsletter and service bookings.
- Admin routes exist for product/category CRUD, image upload, orders/bookings status, document update, banner create/list/delete, review moderation and customer listing.
- Auth middleware checks the database user role for admin endpoints. Passwords are bcrypt-hashed in the user model.
- Read-only API examples: `/api/store/home` returned 3 banners, 18 documents and category/product sections; `/api/store/products?limit=1` returned 1,049 matching records; `/api/store/categories/45` returned New Bikes with 436 products; `/sitemap.xml` returned 1,200 URLs.
- Unauthenticated `/api/admin/stats` returned 401. No protected CRUD endpoint was tested with an admin token.

### Missing/incomplete parity and correctness

- **Product data loss in import:** importer maps core name/code/description/images/prices/category/popularity/stock/featured/bike type/meta title/meta description, but drops legacy `quantity`, `testing_note`, product options, digital-product fields, weight, tax type/inclusive flag, EAN/UPC and meta keywords. `brand` is not populated by the import code. Category keywords and language-specific product/category/document records are also not imported.
- **Unimplemented business models:** no coupon, gift-certificate, FAQ, shipping-rate, tax-rule, payment transaction, product-option/variant, admin-permission, newsletter management, or legacy customer/order import models/routes.
- **Order integrity:** API recalculates price from MongoDB, which is good, but accepts client-supplied `userId`, does not enforce product `disabled`/`purchasable`/stock state, does not decrement/reserve stock, and silently skips invalid product ids if some other line remains. Validate the whole order and bind user identity to the authenticated user.
- **Product enforcement:** public detail route can return disabled products by direct id; cart UI does not check `purchasable`; order endpoint can accept those products. Category listing and search filter disabled products, so direct URL behavior is inconsistent.
- **Search/filters:** query supports escaped regex text search and basic sort; no legacy filter parameters, category facets, manufacturer index or sort by product code.
- **Validation/error handling:** many write routes pass `req.body` directly to Mongoose update/create without field allow-lists or validation; there are missing-record cases that still return success-shaped responses. Upload has a size limit but no MIME/content validation. Frontend admin/store bootstrap catches errors silently.
- **Database relationships:** category parent and product/category references exist, but business consistency is not enforced when deleting categories or changing legacy ids. No migration reconciliation/rollback report is present.
- **Deployment checks:** API database availability and public reads were verified only in the current running environment. Payment, email, CORS/proxy, file persistence, admin auth, and all writes require integration tests against a safe staging database.

## E. Mobile Responsiveness

The measured viewport results apply to the MERN frontend only. At widths 1920, 1440 and 1366 the main fixed-width container is 973px, centered with large unused side space; homepage, category, product, search, contact and cart had no document-level overflow. At 768px the layout switches to one column and tested pages did not overflow. At 390px/360px, the homepage did not overflow and category/product/search/contact/cart pages were checked.

| Screen size | Observed findings |
|---|---|
| 1920px | 973px fixed container leaves substantial unused width. No measured horizontal overflow on tested pages. |
| 1440px | Same 973px fixed content width; no measured horizontal overflow. |
| 1366px | Same fixed width; no measured horizontal overflow. |
| 768px | Navigation collapses to the menu button; tested page containers fit. Category product rows may become crowded but did not exceed the viewport at this size. |
| 390px | Category product row content exceeds the main panel by about 20px; measured document width 383px vs 375px client width. Populated cart table is 407px wide against a 375px client width (32px overflow). Body-level horizontal clipping can hide content rather than make it usable. |
| 360px | Category row exceeds main panel by about 35px; document width 368px vs 345px client width. Populated cart table remains 407px wide vs 345px client width (62px overflow). |

Other findings:

- The category row uses a fixed 110px image plus text and a details button in a flex row; it needs a mobile stacked/card layout or a deliberate responsive reflow.
- The cart uses a five-column table with no mobile card/scroll treatment; a populated cart is not comfortably usable at 390px or 360px.
- Sidebar child menus open on `:hover`; there is no touch expansion control. The header mobile toggle works at CSS level but should be interaction-tested and should close after selecting a route.
- Admin was not available with authenticated data for visual checks. Source-level risks: dashboard statistics use `repeat(5, 1fr)` inline with no mobile breakpoint; tab controls/list actions are dense; the storefront sidebar/footer remains around the admin screen. Admin forms, lists, and controls need responsive validation at every requested width.
- The PHP storefront skin itself uses a fixed 973px desktop layout and has no responsive media queries in the active skin stylesheet. MERN improves the general layout but still needs to meet the explicit mobile usability requirement.

## F. Visual Differences

- **Desktop shell mostly follows the old skin:** 973px centered container, Arial typography, body background, teal navigation/headings, legacy images, left products panel, banner/store-hours composition, product card colors and footer art are carried into `frontend/src/styles/edgware.css` and `frontend/public/styleImages`.
- **MERN admin is not the PHP admin design:** it inherits the public store layout, sidebar and footer; it does not reproduce the PHP admin navigation, toolbar, form/table conventions or module grouping.
- **Content remains partly hard-coded:** homepage introduction, header links, footer links, store contact/hours and service callouts are in React rather than being consistently supplied by migrated PHP content/settings. Changes in PHP-managed content will not automatically appear.
- **Header/category navigation is not fully dynamic:** main nav lacks legacy dropdown/configuration management, while sidebar nesting and mobile interaction differ.
- **Category/search results use simplified horizontal rows and a reduced sort/filter bar.** Verify those against the active PHP template, especially product-card layout, result ordering, stock badges, page controls and category-description placement.
- **Homepage special-offer panel does not match the PHP business rule** (section B); it can display placeholder/ordinary products rather than products in the configured sale category.
- **Runtime browser check:** no broken images were observed on the populated MERN homepage; a React Router future-flag warning appears in the browser console. This is non-blocking but should be handled deliberately before a React Router upgrade.

## G. SEO and URL Issues

- **Legacy URL support is partial.** `LegacyRouteResolver` recognizes `prod_ID`, `cat_ID`, `info_ID`, `_saleItems`, and `_a=viewProd/viewCat/viewDoc`. It does not cover PHP checkout/order actions (`_g=co` with `cart`, `step1`, `step2`, `confirmed`), `tell_ID`, or legacy `search_<term>` URLs. Unknown paths fall back to the homepage rather than a not-found page.
- **Slug mismatch verified:** header/footer use `/category/used-bikes`; API resolves only `/category/used-bikes-210` for the imported category. This is a broken public navigation link and needs an alias or corrected link.
- PHP generates nested category/product/document paths and honors `seo_custom_url` (`includes/sef_urls.inc.php`, `.htaccess`). The importer stores custom-derived slugs but the resolver only reliably preserves numeric suffix URLs; implement 301 redirects or exact alias handling for the full historical set and validate against the legacy sitemap.
- Product/category/document components update title, description and canonical on data load, but the initial `index.html` has only a generic title and viewport. Homepage, search, contact and account pages do not set per-route metadata. There is no server rendering/prerendering evidence for crawlers.
- Canonical URLs use `window.location.origin`; verify production domain/proxy behavior. `robots.txt` derives its sitemap URL from request host/protocol, while sitemap generation can use `PUBLIC_SITE_URL`; ensure both point to the public frontend domain.
- Sitemap and robots endpoints exist, but the visible “Sitemap” link points to `/search`. Sitemap currently returns 1,200 URLs; validate that it excludes placeholder/unpublished records, handles URL escaping, includes canonical public routes, and matches redirects.
- Image `alt` text is generally present for content images; gallery thumbnails use empty alt text. No structured data/Open Graph metadata or consistent page-specific robots directives were found.

## H. Bugs and Errors

### Verified functional defects

1. **Special-offer filter selects the wrong inventory.** PHP home page queries category 44; PHP `_saleItems` selects records with `sale_price > 0`. MERN uses `showFeatured` for the home offers and `special=true`; live API returned only two results, both named `Product`. Fix selection and exclude placeholders.
2. **Used-bike navigation is broken.** `/category/used-bikes` returns 404; the imported category is available as `/category/used-bikes-210`.
3. **Mobile category content clips/overflows** at 390px and 360px.
4. **Populated cart is horizontally unusable** at 390px and 360px because the table exceeds the viewport.
5. **Product purchase conditions differ from PHP.** PHP checks `disabled`, stock and configured out-of-stock behavior; MERN product detail does not enforce `purchasable`, and the order endpoint does not enforce disabled/stock conditions or decrement stock.
6. **Review moderation differs.** MERN schema default `approved: true` publishes new submissions immediately. PHP has an admin pending-review queue and public queries display only approved reviews.
7. **CMS page admin is display-only.** Backend has a document update endpoint but no editor/save UI.
8. **Admin failures can be invisible.** `loadData()` catches and discards errors; empty panels can be mistaken for successful loads.
9. **Legacy unknown routes fall through to homepage**, masking broken links and producing misleading SEO responses.

### Data and operational safety

- `backend/src/scripts/importFromSql.js` now defaults to a read-only dry run; applying it requires both `--apply` and `--replace-existing-data`. It remains a destructive full replacement without a transaction/rollback, so do not run it against production without a verified backup.
- `backend/src/scripts/updateActiveBanners.js` now upserts the specified banners and no longer deletes every banner. Verify banner values and destinations before running it against production.
- SQL backup input exists at the importer's configured external path and the backend `.env` exists, but neither file's sensitive contents were inspected or included in this report.
- `frontend/src/context/StoreContext.jsx` and admin data loading hide selected request failures. Errors need user-visible handling rather than blank success-shaped states.
- API health, catalogue reads, sitemap and robots endpoints responded successfully. The frontend build and backend syntax checks passed. No source-level test suite or end-to-end checkout/admin CRUD test was found/run.

## I. Remaining Development Tasks

### Critical

1. **Protect existing production data before any migration run.** Retire/rewrite the destructive importer and banner script: backup, dry-run diff, idempotent upsert, validation totals, transaction/rollback and explicit confirmation. Remove hard-coded credentials and rotate any credential previously exposed by source history.
2. **Restore order/business invariants.** Validate order lines as a whole; reject disabled, unpurchasable and out-of-stock products; enforce stock reservations/decrement; bind `userId` to authenticated identity; validate payment/delivery/status; calculate taxes/shipping server-side.
3. **Correct catalogue selection and navigation.** Implement the original category-44/sale-price special-offer rules, filter placeholder records, and repair the used-bike alias/link. Validate major category/product pages against PHP data.
4. **Fix mobile clipping.** Reflow category rows and populated cart at 390px/360px; test at all requested sizes and in touch interaction.

### High

1. Complete core product field migration: options/variants, quantity, EAN/UPC, weight/tax, testing note, digital fields and metadata keywords; add gallery/extra-category administration and preserve brand/category taxonomy.
2. Restore checkout parity: coupon/gift voucher, shipping and tax rules, real payment provider hand-off, order detail, confirmation and transaction tracking.
3. Complete admin workbench: editable CMS, banners, product/category images, customer inquiries/newsletter, orders details/print/filters, stock alerts, customers, and explicit error states.
4. Implement missing password recovery/change, profile editing, FAQ, gift certificates and other verified PHP customer workflows.
5. Add historical URL mapping/301s for nested product/category/docs, tell-a-friend, search and checkout actions; ensure unknown paths return 404.
6. Add field validation, allow-listed updates, file type validation, rate limiting, review spam protection and explicit status/not-found errors.
7. Implement admin users and per-module permissions; add settings for SEO, currency, tax, shipping, banners, logo and site content.

### Medium

1. Restore PHP search filters, category scoping, relevant ordering, stock filter and `productCode` sorting; add bounded pagination and stable indexes.
2. Add sales/revenue/stock/review/search reporting, admin logs and order/payment audit views.
3. Make category menus usable on touch and keyboard; make mobile cart and admin lists/forms accessible at 360–768px.
4. Match remaining public templates and editable content; verify every translated/migrated document and product image.
5. Add SEO metadata/prerendering or server rendering, canonical domain configuration, structured data, and a real sitemap page/link.

### Low

1. Align desktop spacing/hero/banner sizing with the active PHP skin and verify at 1920/1440/1366 using comparable screenshots.
2. Resolve React Router future warnings deliberately and add automated route/component checks.
3. Verify social destination links, image alt text, keyboard focus, touch targets and modal dismissal behavior.

### Suggested implementation order

1. Secure data/import workflow and document current MongoDB backup/restore procedure.
2. Fix special offers, used-bike route, disabled/purchasable/stock checks, and mobile category/cart overflow.
3. Complete product data/options and safe inventory management.
4. Rebuild checkout rules and payment/shipping integrations.
5. Expand admin modules from orders/stock/content to customers/reviews/settings/reporting/permissions.
6. Complete legacy redirects, SEO, and responsive visual regression tests.
7. Run staging end-to-end tests across customer and admin workflows before production cutover.

## J. Migration Completion Estimate

The previous 45% estimate is retained only as a historical baseline and is not a current completion score. Recalculate only after safe staging CRUD tests, a product-by-product import reconciliation, authenticated admin/mobile checks, and decisions on the remaining PHP modules. A UI page is not complete until its data/API workflow is verified.
