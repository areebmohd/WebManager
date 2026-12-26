# WebManager

Single-owner workspace for website clients, projects, tasks, INR receipts and renewals. Built with Next.js App Router. The previous Puppeteer service and anonymous endpoint are retired.

## Local use

Use Node.js 22 or 24 and run `npm ci` followed by `npm run dev`. Open http://localhost:3000 in the same browser profile each time. No separate server is required. For a production build run `npm run build` then `npm start`.

1. Create a client and use the plus beside their name to add a website.
2. Open the project to set delivery, domain renewal and maintenance billing dates. Use the shortcuts to add tasks and receipts.
3. Record project instalments against the agreed fee. Maintenance receipts are separate. Advance the billing date manually after collecting a payment.
4. Review Schedule for upcoming and overdue work. Reminders are in-app only.

Active projects are those in progress or under client review. Outstanding balances include any recorded project price less project receipts, including proposals. Live maintenance totals reflect monthly fees for live websites. Revenue counts actual receipts.

## Owner access and storage

Set MONGODB_URI in .env.local and run the following once for a **new** database from the repository root.

    node --env-file=.env.local scripts/setup-owner.mjs

Set WM_OWNER_EMAIL and WM_OWNER_PASSWORD in the local process environment before running setup. Clear them afterwards. Setup saves a salted password hash in MongoDB and generates a recovery key in .env.local on first use. Keep WEBMANAGER_BACKUP_KEY private. Pass --reset with the original key configured to replace credentials and revoke sessions. Hosted instances require HTTPS and a server-side MONGODB_URI pointing to the same database. Visitors can browse empty sections and email the operator to request access. There is no public registration.

The app keeps a seven-day HTTP-only session. Sign out when finished. On an Atlas SRV/TXT DNS refusal the Node process retries using Cloudflare and Google DNS. System network settings stay unchanged.

Changes save to the owner document in webmanager_backups. Revisions protect against concurrent overwrites. Active tabs refresh every 30 seconds and on focus, except while editing. If an edit conflicts, copy your changes, close the editor, refresh and reapply. A working connection is required to save. There is no offline queue.

## Migration and recovery

In Data & backup, use Import browser data once in the original browser profile and origin to bring an earlier local workspace into MongoDB. Download a private export before importing. File restores (v1 or v2) and local imports require confirmation and replace the shared workspace on all devices. Existing browser records and previous CRM leads are left intact. Prior contacts can be imported individually.

## Checks

Run `npm test`, `npm run lint` and `npm run build` before publishing.

## Sales

After signing in, use Contact scraper to search an Indian city and category or import a CSV, vCard, saved HTML page or previous CRM list. Review the results before saving. The local file limit is 2 MB. Only selected records are saved to the workspace. National ten-digit numbers default to India. Check international prefixes and extracted names before use.

Google Maps is the default source. The signed-in scan uses puppeteer-core with installed Chrome locally or packaged Chromium on Vercel. Choose a locality and category, then 2, 5 or 10 scrolls. Type a business category. All businesses are included by default. Filter by a listed or missing website based on the public listing. No business websites are visited. If Maps does not return readable cards, choose OpenStreetMap manually.

OpenStreetMap searches send the city to Nominatim and a geographic area and category to Overpass (overpass-api.de with private.coffee and maps.mail.ru fallbacks). Results depend on published OpenStreetMap phone tags. This is a manual lookup limited to 500 listings and 100 numbers, with a 10-second cooldown and a day of caching. Map data copyright OpenStreetMap contributors, ODbL, https://www.openstreetmap.org/copyright.

WhatsApp outreach opens an individual draft after permission is recorded. Send in WhatsApp and update the outcome manually. Save multiple named templates with {name}, select a recipient and review the personalised draft. Converting a lead moves it to Clients. Leads and the shared template are part of the workspace backup.
