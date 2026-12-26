# Data protection review pack

**Purpose.** This is a plain description of what the system collects and who can see it, written from the code and its security rules, to hand to a data-protection professional or lawyer. It is **not** a legal assessment. It does not say the church complies with the Nigeria Data Protection Act 2023 or any other law. That judgement needs professional advice.

## 1. What personal data the system holds

| Data | Where it comes from | Where it is stored | Who can read it in the system |
|---|---|---|---|
| Member records (name, phone, email, address, date of birth, gender, baptism, emergency contact, notes) | Entered by staff, or the member's own profile | Firestore `members` | Staff with the "view members" permission, within their branch (organisation-wide roles see all branches). A member sees their own record. |
| Visitor details (name, phone, email, visit date, contact preference, consent) | The public **Plan a visit** form | Firestore `visitors`, and **emailed** to the church mailbox and a backup administrator mailbox through FormSubmit | Staff with visitor permissions; the two mailboxes; FormSubmit as the sending service |
| Contact messages (name, phone, email, message) | The public **Contact** form | **Emailed only** (not stored in the system) | The two mailboxes; FormSubmit |
| Prayer requests (optional name and contact, request text) | The public prayer form | Firestore `prayerRequests` | Pastoral roles and the Owner only. Never shown publicly. |
| Pastoral care records | Entered by pastoral staff | Firestore `pastoralCare` | Pastoral roles and the Owner |
| Event registrations (name, phone, email, guests) | The public event form | Firestore `eventRegistrations` | Event administrators |
| Attendance records | Staff check-in, QR self check-in, CSV import | Firestore `attendance` | Staff with attendance permissions |
| Account data (email, name, role, status) | Registration, Google sign-in | Firebase Authentication and Firestore `users` | Account administrators; the person themselves |
| Private messages | Members and staff | Firestore `conversations` | Participants only |
| Finance records (amounts, accounts, descriptions, approvers) | Finance staff | Firestore `financialTransactions` and related | Finance roles |
| Audit log (who did what, when) | Written by the browser on actions | Firestore `auditLogs` | Roles with "view audit log" |
| Public photos | Staff upload | Cloudinary (public URLs) | Anyone with the link, once published |

## 2. Public content
Only items an administrator publishes appear on the public website. Birthdays appear only when the person has consented. Photos need approval before they are shown.

## 3. Third parties that handle data
- **Google Firebase** (Authentication and Firestore): accounts and almost all records.
- **FormSubmit** (formsubmit.co): relays Plan a visit and Contact messages by email.
- **Cloudinary**: public images only. The app is built so that private records are never uploaded there.
- **GitHub**: hosts the website code. The code holds no personal data.
- **Google (Gmail)**: receives the emailed forms.

## 4. How access is controlled
Access is decided by Firestore security rules generated from `src/config/permissions.json`. Hiding a menu item is not the control; the rules are. There are 24 automated tests of the rules. New accounts need administrator approval. The Owner account is created by hand.

## 5. Known gaps to put to the reviewer
1. **Legal basis and consent.** Visitor consent wording was written by the developer, not reviewed by a lawyer. The Privacy page describes what the forms do; it is not a full privacy notice.
2. **Data leaves the system by email.** Plan a visit details are sent to two personal or shared mailboxes through a third-party relay. Decide whether that is acceptable, who may access those mailboxes, and how long messages are kept there.
3. **Retention.** There is no automatic deletion or retention schedule. Records stay until someone removes them.
4. **Data subject requests.** Correction requests are supported for members. There is no built-in process for access, deletion or objection requests; it would be handled manually.
5. **Children's data.** The member form does not separate minors or collect guardian consent.
6. **Cross-border transfer.** Firebase, Cloudinary and the email relay process data outside Nigeria.
7. **Audit trail.** The audit log is written from the browser and is not tamper-proof.
8. **Backups.** Backup files downloaded from the portal contain personal and financial data; their storage and sharing needs a policy.
9. **No breach process** is built into the system.
10. **Registration with the regulator** and any required data-protection officer or impact assessment are outside the system and need advice.

## 6. Questions for the reviewer
- What lawful basis applies to visitors, members, prayer requests and pastoral records, and what wording should the consent text use?
- Is a data-protection impact assessment needed?
- What retention periods should apply to each kind of record?
- Is emailing visitor details through FormSubmit acceptable, or should the church use another route?
- What should the church publish as its privacy notice (it can be pasted into Church settings)?
