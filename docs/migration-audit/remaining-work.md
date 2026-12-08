# Remaining work

8 December 2026. One line per item, in the order to do them. "You" means an owner action. The exact screens are given.

Status labels: COMPLETED AND VERIFIED · COMPLETED BUT NOT VERIFIED · PENDING · BLOCKED BY EXTERNAL PROVIDER · REQUIRES MY APPROVAL

## Now (staging)

| # | Item | Status | Who | How |
|---|---|---|---|---|
| 1 | Deploy `2e4c60e` to staging | PENDING | you | cPanel → Git Version Control → Manage → Pull or Deploy → **Update from Remote** → **Deploy HEAD Commit**; then Setup Node.js App → staging app → **Restart** |
| 2 | Confirm the Atlas role of `station_staging` | COMPLETED BUT NOT VERIFIED | you | Atlas → Security → Database Access → `station_staging` → Edit: only `readWrite @ station_bicycles_staging` |
| 3 | Force HTTPS on `staging-api` | PENDING | you | cPanel → **Domains** → row `staging-api.stationbicycles.co.uk` → switch **Force HTTPS Redirect** on. Do the same for `api.` only when the production work is approved. |
| 4 | Keep-alive cron for staging | PENDING | you | cPanel → **Cron Jobs** → Add New Cron Job → Common Settings "Once Per Five Minutes" → Command: `/usr/bin/curl -fsS -o /dev/null https://staging-api.stationbicycles.co.uk/api/health` |
| 5 | Repair 72 garbled image names in the staging copy | PENDING | you | cPanel → **Terminal**: `cd ~/staging-api-app && node src/scripts/fixImageFilenames.mjs public/images/uploads` (shows the list), then the same command with ` --apply` added. It renames only and never overwrites. Needs item 1 first. |
| 6 | Live order and email test on staging | PENDING | me | Runs once the staging login limit resets. Result in `staging-verification.md` |
| 7 | Re-run the full test suite | PENDING | me | after items 1, 3 and 5 |

## Data (blocked)

| # | Item | Status | Who | How |
|---|---|---|---|---|
| 8 | IONOS database access | BLOCKED BY EXTERNAL PROVIDER | you → IONOS | Call or chat IONOS support. Say: "MySQL database `dbs12930163` on host `db5015859814.hosting-data.io` returns *HY000/1045 Access denied*, and our website shows *Access denied for user 'dbu5401793'*. Please restore access, or give us a phpMyAdmin export, or restore it from your backup." |
| 9 | Export the database | BLOCKED (by 8) | you | IONOS → Hosting → Databases → `dbs12930163` → **phpMyAdmin** → Export → Quick → SQL → save into `D:\Web development\stationbackup-latest\` |
| 10 | Import into a new dated test DB, compare, review with you | PENDING (after 9) | me | `database-migration-report.md` section 3. Production data is never overwritten. |

**Note:** the site's error names user `dbu5401793`, while your note names database `dbs12930163` on `db5015859814.hosting-data.io`. Ask IONOS whether the site's config file (`includes/global.inc.php` in CubeCart 4) points at the right database. A changed password or a moved database would explain the error.

## Images

| # | Item | Status | Who |
|---|---|---|---|
| 11 | Download 3 archived photos (HPIM0008, 0023, 0047; about 5 MB, web.archive.org) | REQUIRES MY APPROVAL | me, on your yes |
| 12 | Use the smaller `medium/` copy of 6 photos (same photo, lower resolution) | REQUIRES MY APPROVAL | me, on your yes |
| 13 | Products 209, 210, 211, 212, 215, 219, 220, 225 (2011 used bikes, 5 photos lost): keep, re-photograph or disable | REQUIRES MY APPROVAL | you decide |
| 14 | Copy the old webspace's `images/uploads` folder by SFTP as a full archive (keeps folder names ending in a space, which Windows loses) | PENDING | you: IONOS → Hosting → SFTP & SSH → credentials; use WinSCP; copy straight to HAW or to a zip |

## Questions for HAW (one ticket)

| # | Question | Status |
|---|---|---|
| 15 | Node.js version and memory/CPU/process limits per app | PENDING |
| 16 | Idle timeout of Node (Passenger) apps; is a 5-minute keep-alive cron acceptable? | PENDING (measured: 17–30 s cold start) |
| 17 | Adding `stationbicycles.co.uk` and `www` to the account: which document root, and can AutoSSL issue right after the DNS change (or by DNS-01 before it)? | PENDING |
| 18 | Backups: frequency, retention, how to restore a folder | PENDING |
| 19 | Outbound SMTP on 587/465 allowed from Node apps | PENDING |
| 20 | Is 69.72.244.203 the right IP for the main domain? | PENDING |

## SEO and accounts (owner logins)

| # | Item | Status | Who |
|---|---|---|---|
| 21 | Search Console (`stationcyclesuk@gmail.com`): export the 16-month Performance and Pages reports as the baseline | PENDING | you |
| 22 | Search Console: is there a Domain property? If not, add one (a DNS TXT record I will show you first) | REQUIRES MY APPROVAL | you |
| 23 | Bing Webmaster Tools: sign in with the same Google account → Import from Search Console | PENDING | you, after the switch |
| 24 | Google Business Profile: name, address, phone 020 8520 6988, hours, website exactly as on the site; copy the "Ask for reviews" link | PENDING | you |
| 25 | Which phone number is correct (020 8520 6988 or 7557)? | REQUIRES MY APPROVAL | you |
| 26 | GA4: none exists. Create one? | REQUIRES MY APPROVAL | you |
| 27 | Gift Certificates sidebar link (no vouchers on the new site): remove? | REQUIRES MY APPROVAL | you |
| 28 | Content conflicts (delivery wording, second WhatsApp number, 90% vs 99%, service prices, "Arch 1") and the FAQ wording | REQUIRES MY APPROVAL | you |

AI assistants (ChatGPT, Gemini, Claude): `robots.txt` allows all crawlers, including GPTBot, Google-Extended and ClaudeBot. `llms.txt`, the FAQ and the business details are consistent. This makes the shop easy to read and cite. It does **not** guarantee that any assistant will recommend it.

## Production

Everything in `production-migration-plan.md`. **REQUIRES MY APPROVAL.**
