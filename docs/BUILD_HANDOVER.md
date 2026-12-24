# Build handover

## What was built
A single-page web app: public church website, and a signed-in portal for members, department leaders, pastors, finance and administrators. See FEATURE_STATUS for exactly what is and is not done.

## Technology
React 19, TypeScript (strict), Vite 8, React Router (hash routing, works on GitHub Pages), Tailwind CSS 4, TanStack Query, custom forms validated with Zod, Firebase Authentication and Firestore, Cloudinary (optional), GitHub Actions. Tests: Vitest, Firebase Emulator (rules), Playwright (browser).

## Repository layout
`src/app` shell, routing, session; `src/features/{public,auth,admin,portal,finance}`; `src/components` shared UI and forms; `src/services` Firebase and Cloudinary access (`backend.ts` is the only file that touches Firebase); `src/config` permissions and defaults; `src/utils` money, dates, accounting, CSV; `tests/{unit,security,e2e}`; `scripts/generate.mjs` builds the rules' role table and indexes from `permissions.json`; `docs/`.

## Decisions worth knowing
- No server: security lives in `firestore.rules` (tested). No Cloud Functions or Storage, so no Blaze plan needed.
- One source of truth for permissions (`permissions.json`), generated into the rules; a unit test fails if they drift.
- Hash URLs (`/#/events`) so links survive static hosting.
- Money as integer kobo; each ledger entry is one debit and one credit, so books always balance.
- Public pages read only records flagged published/approved; private data is never copied to public records beyond what a member consents to.
- A real defect found by the emulator at the end: the role table exceeded Firestore's expression limit and blocked finance approvals; fixed and covered by tests.

## Configuration
Environment variables are listed in `.env.example` and set as GitHub Actions *variables* for the deployed site. Church name, logos (`public/kd-logo.jpg`, `public/rccg-logo.png`) and social links default in `src/config/church.config.ts` and can be changed in Portal -> Church settings.

## Deployment
Push to `main` runs CI then deploys to GitHub Pages (https://rccgkingdomdiplomats.github.io/). At handover the workflow succeeded. The live address could not be opened from the build environment, and Firebase values are not yet configured, so the live site will say sign-in is unavailable until Setup guide Parts B-C are done.

## Remaining manual actions
1. Create the Firebase project, enable Email/Password and Firestore, copy the web config into GitHub variables, add the Pages domain to Authorized domains.
2. Deploy rules and indexes (`npx firebase-tools deploy --only firestore:rules,firestore:indexes`).
3. Create the Owner by hand, run first-time setup, create the chart of accounts.
4. Optional: Cloudinary preset; App Check.
5. Fill in church text (about, vision, mission, leadership, address, phone, email, WhatsApp, YouTube).
6. Decide whether the repository stays public (needed for free GitHub Pages).
7. Try every main flow with a real account on a phone, before announcing it.
8. Take professional advice on data protection.

## Optional paid upgrades (not enabled)
Blaze plan would allow: scheduled Firestore backups, private file storage, push/email notifications, server-side finance totals and tamper-resistant audit via Cloud Functions. Billing must be enabled deliberately, with a budget alert.
