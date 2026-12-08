# GitHub and Vercel deployment

## Deployment layout

Deploy `frontend/` to Vercel as a Vite static site and deploy the Express API separately. The legacy catalogue image tree is excluded from Git, and Vercel function filesystems are not persistent. Configure durable image storage before relying on product images or admin uploads in a serverless deployment.

The image upload tree is excluded from Git, so its files are not included in the backend deployment. Use durable storage for catalogue images and admin uploads; the frontend Vercel deployment does not serve the backend upload directory.

### Cloudinary image storage

The backend uses Cloudinary for durable image delivery and admin uploads. Configure either `CLOUDINARY_URL` (from Cloudinary Console → Settings → API Keys) or all three values below in the backend host's environment settings:

- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

Keep the API secret server-side and never commit or share it. The backend redirects existing `/images/uploads/...` catalogue paths to deterministic Cloudinary URLs, so MongoDB image paths do not need to be rewritten. Admin uploads go directly to Cloudinary when configured. On Vercel, uploads fail with an explicit error if Cloudinary is not configured; local development can still use the local uploads directory.

From `backend/`, first run `npm run images:migrate-cloudinary` to review the local image count and total size. This is a dry run and does not upload files or modify MongoDB. Check that the Cloudinary account has enough storage before running `npm run images:migrate-cloudinary -- --apply`. The apply command uploads supported files and overwrites matching deterministic public IDs, but does not modify MongoDB. Deploy the backend after adding its Cloudinary environment variables.

## HAW shared cPanel deployment

HAW's public hosting page lists Linux shared hosting with cPanel. You have confirmed with HAW that your shared plan also supports Node.js; confirm the available Node LTS version, application manager, startup-file requirements, and outbound IP with their support before deployment. Node.js is not listed on the public shared-plan comparison. HAW's VPS page separately advertises root access if the shared plan proves too restrictive.

Use the React frontend on the main domain and the Express API on an HTTPS subdomain such as `api.example.com`. The domain can stay registered at IONOS; update DNS there using only the exact records/targets HAW provides. Do not change nameservers or DNS records based on guessed IP addresses.

### Deploy the Express API

1. In cPanel, create a Node.js application for the API subdomain. Use a supported Node.js LTS version (Node 20 or newer), set the application root to a private directory containing the contents of `backend/`, and use `loader.cjs` as the startup file. Keep `.env`, `node_modules/`, and uploads out of the web document root.
2. Install production dependencies in the application root using cPanel's application setup/terminal instructions (`npm install --omit=dev`). Restart the application through cPanel after changing code or environment values. Do not manually set `PORT` if cPanel assigns it.
3. Configure these environment variables in the cPanel Node application settings, never in Git:
   - `NODE_ENV=production`
   - `MONGODB_URI` — the Atlas connection string. Ask HAW for the API server's fixed outbound IP and allow only that IP in Atlas Network Access where possible.
   - `JWT_SECRET` — a unique random value of at least 32 bytes.
   - `CORS_ORIGINS=https://example.com,https://www.example.com` — replace with the exact HTTPS frontend origins you actually serve.
   - `PUBLIC_SITE_URL=https://example.com` — replace with the canonical main-site origin.
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`, or `CLOUDINARY_URL`.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and optionally `MAIL_FROM` — use your mail provider's TLS settings for password recovery.
4. Confirm `https://api.example.com/api/health` returns an online response before building the frontend.

### Upload the React frontend

1. On a trusted local machine, from `frontend/`, build with the real HTTPS API origin:

   ```powershell
   $env:VITE_API_URL = 'https://api.example.com'
   npm ci
   npm run build
   ```

   `VITE_API_URL` is included in the public browser bundle; it is an API origin, not a secret.
2. Upload the **contents** of `frontend/dist/` to the main site's HAW document root (for example, `public_html/`). The `frontend/public/.htaccess` file provides the React route fallback; confirm it is present in `dist/` and uploaded so direct product/category URLs work.
3. In IONOS DNS, point the main domain and any `www` hostname to the DNS target HAW provides. Point the API subdomain to HAW's supplied API target. Enable/verify SSL for both hostnames before using them in the frontend build.
4. Test the API health route, homepage/catalogue, login, admin API authorization, product images, and direct navigation to a nested React route. Do not announce production until the site and API are verified against the intended Atlas database.

### Upload the legacy images

The Cloudinary variables on HAW do not configure the local migration command. Since the previous `--apply` attempt reported that Cloudinary was not configured, first put the Cloudinary values in the ignored local `backend/.env` file (never share or commit it), then, from `backend/`, run:

```powershell
npm run images:migrate-cloudinary
npm run images:migrate-cloudinary -- --apply
```

The first command is a dry run. The second uploads the supported image files and does not modify MongoDB. Confirm the local source folder contains the expected images and Cloudinary has enough storage before applying. Verify representative image URLs after upload.

## Keep credentials out of Git

- The repository-level `.gitignore` excludes local `.env` files, dependencies, generated builds, and key files. The checked-in `.env.example` files contain placeholders only.
- Never add `.env` files, MongoDB credentials, JWT secrets, or production API credentials to GitHub. `VITE_*` values are included in the browser bundle and must be treated as public.
- If a secret was ever committed or shared, rotate it; deleting the file in a later commit does not remove it from Git history.
- Before pushing, review `git status --ignored --short` and confirm no `.env` or other credentials are staged.

## Vercel frontend

1. Import the GitHub repository into Vercel.
2. Set **Root Directory** to `frontend`. Use the Vite preset, build command `npm run build`, and output directory `dist`.
3. Add `VITE_API_URL` in Vercel Project Settings for Production (and Preview if used). Its value is the HTTPS origin of the deployed API, without `/api`, for example `https://api.example.com`. This value is public, not a secret. The Vercel build rejects a missing, non-HTTPS, or non-origin value rather than silently deploying a site pointed at localhost.
4. Add the production Vercel URL and any custom website domain to the API's `CORS_ORIGINS` setting as exact comma-separated origins, with no trailing slash.
5. The frontend `vercel.json` provides SPA route fallback and baseline browser security headers. Test direct navigation to a product/category route after deployment.

## API host and production environment

Set these variables in the API host's secret/environment settings; do not put production values in Git:

- `NODE_ENV=production`
- `MONGODB_URI` — production MongoDB connection string; use a dedicated database user with only the permissions the app needs.
- `JWT_SECRET` — unique random value of at least 32 characters. Generate one locally, for example with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`; do not reuse the development value.
- `CORS_ORIGINS` — exact HTTPS origin(s) for the Vercel site and any production custom domain.
- `PUBLIC_SITE_URL` — canonical HTTPS website origin used by the sitemap.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and optionally `MAIL_FROM` — required for account password-reset emails. Use your mail provider's TLS settings; keep credentials in the hosting environment, not Git.
- `PORT` is normally assigned by the hosting provider.

Restrict database network access to the API host's supported private network or outbound IPs where possible. Do not expose MongoDB directly to the public internet.

Customer registration requires the legacy account details, a matching password confirmation, and terms acceptance. Customer and administrator password-reset links are random, single-use, expire after 30 minutes, and are stored only as hashes. Configure the SMTP variables and `PUBLIC_SITE_URL` before offering password recovery; a missing mail configuration is reported instead of pretending an email was sent.

If you do not use Cloudinary, the API must run on a host with persistent disk mounted at `backend/public/images/uploads`. Back up uploaded images and the database separately.

The SQL importer no longer creates an administrator. To create one explicitly, set `INITIAL_ADMIN_EMAIL` and a unique `INITIAL_ADMIN_PASSWORD` (at least 20 characters and at most 72 UTF-8 bytes; generate a 64-character value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), then run `npm run admin:create` from `backend/`. This command refuses to overwrite an existing account. Remove the bootstrap variables afterwards, sign in, and set a separate long-term password under **My Account → Change Password**. If the old built-in password may already exist in the database, reset it before launch by temporarily setting `ADMIN_EMAIL` and `ADMIN_NEW_PASSWORD`, then running `npm run admin:reset-password` from `backend/`; remove those variables afterwards.

## Legacy SQL import

The importer reads `SQL_BACKUP_PATH` from `backend/.env` (or its documented default path). From `backend/`, run `npm run import:sql` first. This is a read-only dry run: it reports source row counts and does not connect to MongoDB. After verifying the SQL backup and taking a restorable MongoDB backup, run `npm run import:sql -- --apply --replace-existing-data`. Both flags are required; this deletes and recreates the imported categories, products, pages, banners, and reviews. Valid registered customers and administrators are merged without overwriting existing MERN accounts; guest checkout records are excluded. Their legacy salted MD5 password hashes are retained only for login-time verification and upgraded to bcrypt after a successful login. Conflicting or invalid accounts are reported as skipped. Customer/order history and orders are not imported.

Checkout/payment choices remain display-only. Do not configure or advertise payment processing, and do not treat an order or payment as completed through this site.

## Before launch

- Confirm the GitHub repository visibility is intentional and inspect staged files for secrets.
- Set distinct production secrets; never use the local `.env` values.
- Create/verify the production admin account and use a unique password with MFA on the hosting and database accounts.
- Verify API health, login, admin authorization, product images, cart behavior, and the display-only checkout choices against production data before announcing the site. Do not test or advertise payment processing; it is not implemented.
- Check that CORS only lists the intended website origins and that the Vercel response includes the configured security headers.
- Configure backups and a rollback path before importing or modifying production catalogue data.

## Moving stationbicycles.co.uk from the old PHP site to this site

Goal: Google keeps the rankings. Every old URL, title and description stays the same, and Google
sees a single address (`https://www.stationbicycles.co.uk`).

Before the switch:

1. Import the newest old-site database if IONOS can provide it (`npm run import:sql -- --apply --replace-existing-data`,
   then `npm run seo:legacy-map`), so categories and products added after May 2024 keep their URLs.
2. Build and prerender: `cd frontend && npm run build`, then `cd ../backend && npm run seo:prerender`.
   Always run the prerender after a build, because the build empties `frontend/dist`.
3. Upload `deploy-zips/api-public-uploads.zip` to the API folder and extract it so `public/uploads/flashbanner`
   exists (homepage banners). It is not in Git.
4. Deploy (cPanel Git: Update from Remote, then Deploy HEAD Commit) and check `https://api.stationbicycles.co.uk/api/health`.
5. In HAW cPanel, add `stationbicycles.co.uk` and `www.stationbicycles.co.uk` as domains pointing at the
   frontend folder, and issue SSL certificates for both (AutoSSL).
6. API environment: `PUBLIC_SITE_URL=https://www.stationbicycles.co.uk`, and `CORS_ORIGINS` includes
   `https://www.stationbicycles.co.uk,https://stationbicycles.co.uk`.

The switch (IONOS DNS):

7. Change only the `A` records for `@` and `www` (and `AAAA` if present) to the HAW server IP.
   Do not touch `MX`, `TXT` (SPF/DKIM/Google verification) or the `blog` record: email and the blog keep working.

Straight after the switch:

8. Check: `http://stationbicycles.co.uk/about-us/info_5.html` redirects once to `https://www.stationbicycles.co.uk/about-us/info_5.html`,
   the page title is unchanged, `/sitemap.xml`, `/robots.txt` and `/llms.txt` load, and an old image such as
   `/images/uploads/01.jpg` redirects to the API.
9. Google Search Console: URL Inspection on the homepage and a few product pages, then submit `/sitemap.xml`.
10. Bing Webmaster Tools: add the site and submit the sitemap (ChatGPT search and Copilot use Bing's index).
11. Google Business Profile: website field stays `https://www.stationbicycles.co.uk/`; reviews are attached to
    the profile, not the hosting, so they are not affected.
12. Watch Search Console > Pages for new 404 errors during the first two weeks and add redirects for any old URL
    in `backend/src/data/legacyRedirects.json`, then prerender and deploy again.
