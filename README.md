# WebManager

Single-owner workspace for website clients, projects, tasks, INR receipts and renewals. Built with Next.js App Router. The former scraper, outreach service and anonymous sync endpoint are retired.

## Local use

Use Node.js 22 or 24 and run `npm ci` followed by `npm run dev`. Open http://localhost:3000 in the same browser profile each time. No separate server is required. For a production build run `npm run build` then `npm start`.

1. Create a client and use the plus beside their name to add a website.
2. Open the project to set delivery, domain renewal and maintenance billing dates. Use the shortcuts to add tasks and receipts.
3. Record project instalments against the agreed fee. Maintenance receipts are separate. Advance the billing date manually after collecting a payment.
4. Review Schedule for upcoming and overdue work. Reminders are in-app only.

Active projects are those in progress or under client review. Outstanding balances include any recorded project price less project receipts, including proposals. Live maintenance totals reflect monthly fees for live websites. Revenue counts actual receipts.

## Storage and recovery

Changes save in localStorage on this origin. Anyone using the same browser profile can access them. Clearing browser data deletes local records. Keep private copies from Data & backup. Exports include contact details and payment history in plain JSON. Do not store passwords in notes.

The initial load reads legacy `ashu_client_work_v1` projects if no current workspace exists. Original records stay untouched. Data & backup can restore version 1 or 2 exports, replacing the workspace after confirmation. Previous CRM contacts can be selected individually from browser storage or the old MongoDB leads collection. No bulk import or messaging happens on launch. Sample mode is temporary.

## Optional cloud backup

For manual owner transfers only, configure `MONGODB_URI` and a high-entropy random `WEBMANAGER_BACKUP_KEY` of at least 32 characters in the private server environment. Keep secrets out of Git and client-side environment variables. Use HTTPS when hosted. The backup key grants access to the shared backup and previous CRM contacts. The app never saves it in browser storage.

Cloud saving replaces the single owner snapshot in `ashu_websites.webmanager_backups`. Restoring replaces local records after confirmation. There is no automatic cross-device sync. Previous collections remain unchanged. Without both environment variables cloud access is disabled. This is a single-owner tool, not a hosted multi-user CRM.

## Checks

Run `npm test`, `npm run lint` and `npm run build` before publishing.
