# Backup and recovery

## What is stored where
- **Code and settings files:** GitHub (the repository). Keep it, it is your copy of the application and security rules.
- **Data (members, finance, and so on):** Firestore only. This is what needs backing up.
- **Pictures:** Cloudinary.

## Honest position
The free Spark plan has **no automatic Firestore backup and no point-in-time recovery**. Scheduled backups and managed export need the Blaze plan (and a Cloud Storage bucket), which this project does not use. So the free options are manual:

1. **Spreadsheet exports.** Members, Visitors, Event registrations, Attendance, Audit log and every finance report have an *Export CSV* button. Do this regularly (monthly at least, and before any big change) and keep the files somewhere private and access-controlled, because they contain personal data. This is a convenient copy for reading and rebuilding, **not** a complete tested backup: it does not capture everything (for example conversations, notifications, rosters or relationships between records).
2. **Portal backup download.** Portal → Church settings → **Download backup** saves one JSON file with every record your account can read (members, visitors, attendance, events, finance, audit log and more). Private messages are not included. It is a manual copy, so a restore means re-entering or re-importing data; it has not been tested as a restore. Keep the file private.
3. **Source code:** already safe in GitHub. Restore by cloning it.
4. **Firestore deploys:** `firestore.rules` and `firestore.indexes.json` are in the repository; redeploy with the command in the Setup guide.

If the church needs a real backup and recovery plan, the practical step is to upgrade deliberately to Blaze with a spending budget alert and enable scheduled Firestore exports. Ask a technical adviser, and test a restore before relying on it.

## After accidental deletion
- Stop making changes. Posted finance entries cannot be deleted from the app. Deleted members, visitors or departments must be re-entered from the latest CSV export.
- Deleted authentication users: recreate in the Firebase console, then re-approve.
- The Audit log shows who did what and when.

## Restoring from nothing
New Firebase project -> Part C of the Setup guide -> create the Owner -> re-enter data from exports.
