# Order & Enquiry Notification Emails — Staging Build and Testing Report

Date: 8 December 2026. Scope: staging only, approved 8 Dec 2026.

Nothing was changed on:
- production;
- DNS;
- the old PHP site;
- the production database (`station_bicycles`). It was only read, to make the staging copy.

No email was sent to any real address. Every test ran against a local test mail server on this PC.

**Status: built and tested locally against the staging database. Not yet deployed.** Deploying needs the HAW settings in section 4, done by you, before the cPanel deploy.

---

## 1. Staging and production separation (requirement 1)

| What | Before | Now |
|---|---|---|
| Staging database | Shared `station_bicycles` (the future production data) | **`station_bicycles_staging`**: full copy, created by `backend/src/scripts/createStagingCopy.mjs` |
| Customer data in staging | Real | **Masked**:<br>• 1,614 customer accounts → `customer-<id>@staging.invalid`, no phone or address, unusable password;<br>• review emails masked;<br>• the 9 admin accounts kept so admin login still works.<br>Check: 0 real customer emails remain. |
| Safety lock in the API | none | On start-up the API checks `APP_ENV` against the database name:<br>• `APP_ENV=staging` **refuses to start** unless the database ends in `_staging`;<br>• `APP_ENV=production` refuses a `_staging` database and refuses a test email redirect. |
| Email in staging | would go to real recipients | `APP_ENV=staging` sends **every** email to `EMAIL_REDIRECT_TO` (your test inbox). The subject is marked `[STAGING for original@address]`, with an `X-Original-To` header. Without a test inbox set, staging sends nothing. |

Production stays as it is: no production deployment of the new stack exists yet. At migration time the production API is created with `APP_ENV=production`, its own database user and the real database (Phase F, step 3).

## 2. What was built

| Requirement | Implementation |
|---|---|
| 2. Order notification to the shop | Sent to `SHOP_NOTIFY_EMAIL` (default info@stationbicycles.co.uk). Reply-To is the customer. |
| 3. Order confirmation to the customer | Plain-text and HTML versions; shop address, phone and WhatsApp in the footer; Reply-To is the shop. |
| 4. Contact form and service booking notifications | To the shop, with Reply-To set to the customer, so the shop can answer with a plain reply. |
| 5. Order content | Order number, date, customer name, email, phone and full address, every product with code, quantity, unit price and line total, subtotal, delivery and **total**, delivery and payment method, customer notes. |
| 6. Secure SMTP | Settings only from server environment variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`). STARTTLS is required. Nothing is in GitHub or the frontend: the built bundle was searched and contains no SMTP or database settings. |
| 7. Validation, errors, logging | • Server-side validation of name, email, phone, address, postcode, quantities (1–99), products (must exist and be enabled), and delivery and payment method.<br>• All customer text is HTML-escaped in emails; email headers cannot be injected.<br>• A failed email never fails the order.<br>• Log lines such as `[email] sent kind=order-shop ref=EC-… attempt=1` show addresses masked (`jo***@domain`) and never print passwords.<br>• A permanent email log is kept in the database (`emailoutboxes`). |
| 8. No duplicate emails | • The browser creates one checkout reference per basket, and repeat submits of the same basket return the first order (the server also enforces a unique index).<br>• Each email has a unique key per order, so it can exist only once.<br>• The checkout button ignores a second click while sending. |
| 9. Test addresses only | The staging redirect (section 1) plus masked customer data in the staging database. |
| 10. Retry | Failed emails retry automatically after 1 min, 5 min, 15 min, 1 h and 4 h, then are marked `dead`. Admins can list emails and retry a failed one:<br>• `GET /api/admin/email-outbox`<br>• `POST /api/admin/email-outbox/:id/retry`<br>Both need orders permission. |
| Abuse protection | Rate limits: checkout 20 per 15 min per connection; contact and booking 10 per 15 min. `TRUST_PROXY=1` on HAW makes these per visitor. |

Files changed or added:
- Backend:
  - `config/appEnv.js`, `utils/emailAddress.js`, `utils/orderRules.js`;
  - `services/email.js`, `services/emailTemplates.js`, `services/notifications.js`;
  - `models/EmailOutbox.js`, `models/Order.js` (`idempotencyKey`);
  - `routes/orders.js`, `routes/store.js`, `routes/admin.js`, `app.js`, `server.js`;
  - `.env.example`;
  - scripts `createStagingCopy.mjs`, `e2eNotifications.mjs`;
  - tests `services/notifications.test.js`.
- Frontend: `pages/CartCheckoutPage.jsx`.

## 3. Test results

### 3.1 Unit tests: `npm test` — **38 / 38 pass** (28 existing + 10 new)

New tests cover:
- the staging/production database lock;
- the email redirect rules;
- email and phone validation;
- the checkout reference;
- order content in both emails;
- HTML escaping of customer text, and the header-injection guard;
- error messages keeping out server details.

### 3.2 End-to-end — **35 / 35 checks pass**

Setup:
- API running locally with `APP_ENV=staging` on `station_bicycles_staging`;
- local test mail server; test addresses only (`@example.test`).

| # | Test | Result |
|---|---|---|
| 1 | Order accepted; total calculated by the server (£33.99 = 2 × item 1 + 1 × item 2) | PASS |
| 2 | Shop and customer email both sent, **only to the staging test inbox**, each marked with its original recipient | PASS |
| 3 | Shop email contains order number, name, email, phone, address, "2 x Multiple Grips", "TOTAL: £33.99"; subject marked STAGING | PASS (8 checks) |
| 4 | Same checkout submitted again → same order returned, no new order, no new email | PASS |
| 5 | **5 simultaneous submits** of one checkout → 1 order (one 201, four 200 duplicates), exactly 2 emails | PASS |
| 6 | Invalid email, missing address, bad reference, quantity 0, unknown product, bad contact email → all rejected (400) | PASS (6 checks) |
| 7 | Contact message and service booking → 1 shop email each; Reply-To is the customer | PASS (4 checks) |
| 8 | **Mail server failing (451 temporary error):** order still accepted; both emails marked `failed`, next try in 60 s; nothing delivered | PASS (3 checks) |
| 9 | **Automatic retry:** mail server restored → both emails sent on attempt 2, still exactly 2 emails | PASS (2 checks) |

### 3.3 Extra checks

| Test | Result |
|---|---|
| Mail server switched off (connection refused) | Order 201. Emails `failed` with `ESOCKET: connect ECONNREFUSED`, queued for retry |
| Browser: real checkout page on local site, **double-click** on Confirm Order | One request, one order (`EC-167411-739`, £74.99), "Order Confirmed" shown, 2 emails |
| Start API as staging against the production database | **Refused to start** |
| Start API as production with a test redirect set | **Refused to start** |
| Production database after all tests | Unchanged: orders 0, contact 0, bookings 0, no email log collection |
| Staging database after tests | Test orders, messages, bookings and email log entries deleted; back to 0 |
| Frontend production build | Builds. The bundle contains no SMTP or database settings |

Sample customer email, as received by the test inbox (text part):

```
Hello Browser,

Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps.

Order number: EC-167411-739
Placed: 8 Dec 2026, 11:26

- 1 x CBC Urban Max Light Helmet (CBO92) @ £74.99 = £74.99

Subtotal: £74.99
Delivery: £0.00
TOTAL: £74.99

Delivery method: Store Collection (Station)
Payment method: Pay on Collection

If anything is wrong, reply to this email or call us, quoting your order number.
--
Station Bicycles, 1 Upper Walthamstow Road, London E17 3QG
Tel 020 8520 6988 · WhatsApp +44 7460 306205 · info@stationbicycles.co.uk
```

### 3.4 Not tested yet

- Delivery through HAW's real SMTP server, and how Gmail and Outlook display the HTML. This needs the staging deploy (section 4).
- The two admin email-log endpoints over HTTP with an admin login. They are covered by the same database code that the retry test exercised.

## 4. To deploy to staging (your actions, in this order)

1. **MongoDB Atlas → Database Access → Add user** `station_staging`, role **readWrite on `station_bicycles_staging` only**. A user limited to the staging database cannot touch production even by mistake.
2. **cPanel → Setup Node.js App → `api.stationbicycles.co.uk` → Environment variables:**
   - `APP_ENV` = `staging`
   - `MONGODB_URI` = the connection string for the new user, ending in `/station_bicycles_staging?retryWrites=true&w=majority`
   - `EMAIL_REDIRECT_TO` = **a test inbox you own** (not info@, not a customer)
   - `SHOP_NOTIFY_EMAIL` = optional (it is redirected anyway)
   - `TRUST_PROXY` = `1`
   - keep the existing `SMTP_*`, `MAIL_FROM`, `JWT_SECRET`, `CORS_ORIGINS`, `PUBLIC_SITE_URL`
3. Tell me when done. I then commit, push and rebuild the frontend `dist`. You click **Update from Remote → Deploy HEAD Commit**.
4. I place one test order on new.stationbicycles.co.uk with a test address. You confirm the 2 emails arrived in the test inbox. I then delete the test order.

If the code is deployed before step 2:
- the API starts with emails switched off (they wait in the queue);
- it still uses the shared database. Do step 2 first.

Note: once `api.stationbicycles.co.uk` uses the staging database, the staging site shows the staging copy. Product data is identical today, but anything changed in staging admin stays in staging.

## 5. Open points (need your decision)

1. **Customer email wording:** approved by the owner (8 Dec 2026) and applied: "Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps."
2. **Payment (blocker B2)** is unchanged. "Card / Online" still has no gateway, and the email shows the method the customer picked.
3. Customers get no automatic acknowledgement for contact or booking forms; only the shop is notified. This can be added if you want it.
4. **Passenger idle shutdown:** HAW may stop the Node app when idle, and retries then wait until the next visitor wakes it. Ask HAW about the "pool idle time" setting, or allow a 5-minute cron ping of `/api/health`.
5. My local `backend/.env` still points at `station_bicycles`. I recommend switching it to `station_bicycles_staging`, so local development can never write to the real data.
