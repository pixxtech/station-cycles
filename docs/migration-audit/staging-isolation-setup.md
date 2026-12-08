# Staging isolation: findings and setup steps

Date: 8 December 2026.

## Findings (verified from outside)

| Question | Answer | Evidence |
|---|---|---|
| Where does the live (production) website run? | IONOS, old PHP CubeCart: Apache, PHP 5.6.40, IP 217.160.0.79, with its own MySQL database. It does **not** use any Node API. | DNS A records; HTTP headers; no reference to `api.stationbicycles.co.uk` in the live pages |
| Is there a production Node API today? | **No.** The new site has not been launched; no production API exists yet. | — |
| Who uses `api.stationbicycles.co.uk`? | Only the staging site `new.stationbicycles.co.uk`, whose JS bundle contains that address. | The live site, blog.stationbicycles.co.uk (WordPress) and leabridgecycles.co.uk contain no reference to it |
| What is shared today? | The MongoDB database `station_bicycles` (the future production data). Staging writes to it. | Staging API configuration |

Note on the database: it contains real customer email addresses, and the staging API can send email. In principle, a real customer using "forgot password" on the staging site could receive a reset email. This is a further reason to separate now.

Not visible from outside: whether another app in the HAW cPanel account points at this API. Check this in cPanel → Setup Node.js App.

## Recommended layout

| | Live today | Staging (after setup) | Production (at migration, with approval) |
|---|---|---|---|
| Website | IONOS PHP, unchanged | new.stationbicycles.co.uk | www.stationbicycles.co.uk on HAW |
| API | none | **new, separate Node app** `staging-api.stationbicycles.co.uk` | `api.stationbicycles.co.uk` (left untouched until then) |
| Database | IONOS MySQL | `station_bicycles_staging`, DB user `station_staging` | `station_bicycles`, separate production DB user |
| Email | IONOS | all redirected to the test inbox | live |

Under this layout, `api.stationbicycles.co.uk` is **not changed at all**. Staging moves to its own app and its own settings.

## Steps

### A. MongoDB Atlas: safe to do now; changes nothing that is running

1. Sign in at cloud.mongodb.com and open the project that holds the cluster.
2. Left menu: **Security → Database Access → + Add New Database User**.
3. Authentication Method: **Password**. Username: `station_staging`. Click **Autogenerate Secure Password**, then **Copy** it into your password manager.
4. **Database User Privileges** → *Specific Privileges* → **Add Specific Privilege**:
   - Role: `readWrite`;
   - Database: `station_bicycles_staging`;
   - Collection: leave empty.
   - Do **not** add any other role, and no "Built-in Role".
5. Click **Add User**.
6. Left menu: **Security → Network Access**. Confirm that `69.72.244.203` (HAW) is listed. Change nothing there.
7. Build the connection string:
   - Left menu **Database → Connect → Drivers**, and copy the string;
   - replace `<db_username>` with `station_staging` and `<db_password>` with the new password;
   - put `/station_bicycles_staging` before the `?`.

   It looks like this:
   `mongodb+srv://station_staging:PASSWORD@<cluster>.ldttmgv.mongodb.net/station_bicycles_staging?retryWrites=true&w=majority`

Keep it in your password manager. Do not send it to me or put it in GitHub.

### B. DNS: one new record. Chosen by the owner 8 Dec 2026 (Option 1). Add it only after you approve the exact record below

| Field | Value |
|---|---|
| Zone | `stationbicycles.co.uk` (IONOS) |
| Type | **A** |
| Host / name | `staging-api` (full name `staging-api.stationbicycles.co.uk`) |
| Points to (IPv4) | `69.72.244.203` (HAW server; the same IP `new` and `api` use) |
| TTL | 1 hour (3600) |

- Checked on 8 Dec 2026: the name does not exist yet, and there is no wildcard record that it could clash with.
- Nothing else changes: nameservers, @, www, MX, SPF, DKIM, DMARC, autodiscover, ftp, new, api and blog stay exactly as they are.
- No AAAA record is added.

At IONOS: **Domains & SSL → stationbicycles.co.uk → DNS → Add record → A**. Enter the values above and save.

### C. cPanel: creates a new app; does not touch `api.stationbicycles.co.uk`

Security note: the existing `api.stationbicycles.co.uk` app folder is also its web folder, so its source code is publicly readable (for example `/src/server.js` and `/package.json`). No secrets are exposed: `.env` is blocked and the settings live in cPanel. The new staging app keeps its code **outside** the web folder. The existing app is left as it is, as instructed, and this should be fixed when the production API is set up.

1. **Domains → Create A New Domain**:
   - Domain: `staging-api.stationbicycles.co.uk`;
   - untick **Share document root**;
   - Document root: `staging-api.stationbicycles.co.uk` (that is, `/home/leabridg/staging-api.stationbicycles.co.uk`);
   - click **Submit**.
2. Wait until the DNS record from B resolves (usually 15–60 minutes). Then **SSL/TLS Status** → tick `staging-api.stationbicycles.co.uk` → **Run AutoSSL**. Wait for the green padlock icon.
3. **File Manager**:
   - create the folder `/home/leabridg/staging-api-app`;
   - then open `/home/leabridg/api.stationbicycles.co.uk`, right-click `public` → **Copy** → destination `/home/leabridg/staging-api-app`.
   This copies the product images. The original folder stays unchanged.
4. **Setup Node.js App → Create Application**:
   - Node.js version: **the same as the existing api app** (open the existing app only to read its version; change nothing there);
   - Application mode: **Production**;
   - Application root: `staging-api-app`;
   - Application URL: `staging-api.stationbicycles.co.uk`;
   - Application startup file: `loader.cjs`.
   - Click **Create**. cPanel may place a sample `loader.cjs`; the deploy replaces it.
5. In the new app, under **Environment variables**, add these and click **Save**:

| Name | Value |
|---|---|
| NODE_ENV | `production` |
| APP_ENV | `staging` |
| MONGODB_URI | the `station_staging` connection string from A7 (ends in `/station_bicycles_staging?…`) |
| JWT_SECRET | a **new** value from the command below. Never the api app's value |
| CORS_ORIGINS | `https://new.stationbicycles.co.uk` |
| PUBLIC_SITE_URL | `https://new.stationbicycles.co.uk` |
| SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, MAIL_FROM | the mailbox settings the api app uses now (read them there; change nothing there) |
| EMAIL_REDIRECT_TO | your test inbox (not info@, not a customer) |
| SHOP_NOTIFY_EMAIL | leave empty, or any address (it is redirected anyway) |
| TRUST_PROXY | `1` |

To generate a JWT secret on your PC (PowerShell):

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | ForEach-Object { $_.ToString('x2') }) -join ''
```

6. Tell me when steps A–C are done. Do not deploy yet.

### D. Prepared locally (8 Dec 2026), not yet committed or deployed

- `.cpanel.yml`:
  - the backend is deployed **only** to `/home/leabridg/staging-api-app`;
  - `api.stationbicycles.co.uk` is no longer deployed to;
  - the frontend still goes to `new.stationbicycles.co.uk`.
- `frontend/.env.staging`: the staging build calls `https://staging-api.stationbicycles.co.uk`. `frontend/.env.production` is unchanged and used only for the production build at migration (`npm run build:production` → `dist-production`).
- `npm run build` now builds staging.
- The prerendered pages and the old-image redirects in staging `.htaccess` point to `staging-api`. Pages are generated from `station_bicycles_staging`.
- Checked:
  - the JS bundle contains only `staging-api.stationbicycles.co.uk`;
  - 0 changes to title, description, canonical or structured data against the live staging build;
  - no secrets in `dist`.
- The staging API sends `X-Robots-Tag: noindex`, and its robots.txt disallows everything.

Order after you finish C:
1. I commit and push.
2. You click **Update from Remote → Deploy HEAD Commit**.
3. In the new Node app: **Run NPM Install → Restart**.
4. I verify:
   - SSL for `staging-api`;
   - `/api/health`;
   - the start-up log shows `APP_ENV: staging (database station_bicycles_staging)`;
   - CORS allows only `new.`, and the noindex header is present;
   - the staging site uses the new API;
   - checkout, contact form and service booking each produce emails in your test inbox only;
   - the test records are deleted afterwards.

Until then, the live staging site keeps using the old api app. Do **not** deploy before steps A–C are done, or the staging site would call an API that does not exist yet.
