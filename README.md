# WebManager

Single-owner workspace for website clients, projects, tasks, INR receipts and renewals. Built with Next.js App Router. The former scraper, outreach service and anonymous sync endpoint are retired.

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

The setup command creates a random owner key in the ignored .env.local file if needed, stores its digest in ashu_websites.webmanager_access and sets up expiry for sessions. Existing owners are never reset by this command. Save the WEBMANAGER_BACKUP_KEY value in a password manager. Sign in with that value on each trusted device. Never put either secret in client code or Git. Hosted instances require HTTPS and a server-side MONGODB_URI pointing to the same database. The remote app uses the owner digest from MongoDB.

The app keeps a seven-day HTTP-only session. Sign out when finished. On an Atlas SRV/TXT DNS refusal the Node process retries using Cloudflare and Google DNS. System network settings stay unchanged.

Changes save to the owner document in webmanager_backups. Revisions protect against concurrent overwrites. Active tabs refresh every 30 seconds and on focus, except while editing or exploring samples. If an edit conflicts, copy your changes, close the editor, refresh and reapply. A working connection is required to save. There is no offline queue.

## Migration and recovery

In Data & backup, use Import browser data once in the original browser profile and origin to bring an earlier local workspace into MongoDB. Download a private export before importing. File restores (v1 or v2) and local imports require confirmation and replace the shared workspace on all devices. Existing browser records and previous CRM leads are left intact. Prior contacts can be imported individually. Sample mode is temporary.

## Checks

Run `npm test`, `npm run lint` and `npm run build` before publishing.
