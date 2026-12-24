# Security

## Model in one paragraph
There is no server of our own. The browser talks directly to Firebase, so **the Firestore Security Rules (`firestore.rules`) are the only real enforcement**. The React app hides things for convenience, nothing more. The rules are deny-by-default, generated from `src/config/permissions.json` so the app and database share one definition, and are tested against Google's emulator on every push (24 tests, all passing at handover).

## Authentication
Email and password (Firebase Authentication). A new account is created *pending* with the lowest role; the rules refuse any self-registration that asks for a higher role or an active status. An administrator approves it. The **Owner can only be created by hand in the Firebase console**; no screen or request from the website can create or promote one.

## Roles and permissions
Roles map to granular permissions (`members.view`, `finance.approve`, ...). Roles are read by the rules from the user's record in Firestore, which users cannot edit (except their own name and phone). Managers may only assign roles beneath their own, never to themselves, never to or from an Owner, and only inside their organisation and branches. Extra per-person grants can be set only by the Owner.

## Isolation
- **Organisation:** every record carries `organizationId` and rules compare it to the signed-in user's.
- **Branch:** branch-scoped records carry `branchId`; branch administrators are limited to their branches. Queries must include the branch filter, so the selector is not the boundary, the rules are.
- **Departments:** access to discussions, rosters, tasks and department documents requires an active membership record, and a record's branch must match its department.

## Private data
- Member records: staff with permission only; a member reads only their own.
- Pastoral care and prayer requests: pastors, senior pastors and the Owner (who holds every permission by design). Administrators, branch administrators and department heads cannot read them. Choose your Owner carefully, and consider who needs that level of access.
- Private messages: readable only by the two participants. **Not end-to-end encrypted**; reported messages are copied to administrators by the person reporting them.
- Public website content comes from separate "published" fields and records; nothing private is exposed because it exists in the database. Birthdays are published into a separate record containing only name, day and month (and a photo with extra consent), and only if the member agreed.

## Finance
Entries are double-entry (one debit account, one credit account, equal amount, integer kobo). The rules enforce: new entries start as drafts; only the author edits a draft; a *different* user with approval permission posts it; amounts above a configurable limit need the Owner or Finance Administrator; posted entries cannot be changed or deleted; reversals must exactly mirror the original and can occur once. This is enforced by the database rules, not by a server.
**Limits:** reports are calculated in the browser from up to 5,000 posted entries (a warning appears beyond that), and there is no server-side ledger total, bank reconciliation or immutable external audit. For a large or audited operation, add a trusted backend (Cloud Functions, which needs the paid Blaze plan).

## Public forms
Visitor registration, prayer requests and event registration can be submitted without an account. Rules restrict the exact fields, length, status and server timestamp, and require an open public branch or event. They cannot be read back by the public. They can still be spammed; enable **Firebase App Check** (Setup guide) and review sign-ups.

## Secrets
Only Firebase *web* configuration and the Cloudinary cloud name and preset appear in the site; these are public identifiers. No service-account key, API secret or password is in the repository, and `.gitignore` excludes `.env` files. Never add them to GitHub variables for the site build.

## Cloudinary
Unsigned uploads are accepted only for small public images (the app checks type and size; set the same limits in the preset). Anything uploaded is reachable by link. Never upload private documents.

## Audit log
Create-only for signed-in staff, readable only with `audit.view`, and cannot be edited or deleted from the app. Entries record field names, never values. **Limitations:** entries are written by the browser, so they cannot be guaranteed complete (a failed write is only logged to the console), and someone with legitimate write access could add a misleading entry under their own name. Truly tamper-proof logging requires a trusted backend. Deleting the Firestore data directly in the Firebase console bypasses everything.

## Other known limitations
- No push notifications, email or SMS (in-app only).
- Private file storage is not provided (Firebase Storage needs Blaze); the Documents feature stores links only.
- Rules cannot count records, so there is no rate limiting except App Check and Firebase quotas.
- Account suspension takes effect at the next request (rules read status each time), but an already-open page keeps showing cached screens until refreshed.
- Data-protection compliance (e.g. Nigeria Data Protection Act 2023) is not claimed. The app provides consent checkboxes, access restriction, correction requests and export, but the church must take professional advice on its obligations (registration, retention, breach procedure).

## Review routine
After any change to `permissions.json` or `firestore.rules`: run `npm run rules:generate`, keep `npm run test:rules` green (CI does this), and have a second person review the diff. Periodically review the Accounts list, the Audit log and who holds finance roles.
