# Feature status

Status at handover. "Tested" means automated tests exercise the main flow and the access rules (see the Test results section). Nothing has yet been used by real church staff against a real Firebase project: that is the first thing to do after setup.

Key: **Tested** = implemented and automatically tested. **Needs setup** = implemented, needs your Firebase/Cloudinary configuration. **Partial** = works with the limits stated. **Not built** = not in this version.

| Area | Status | Notes |
|---|---|---|
| Public website (home, about, services, events, calendar, news, ministries, branches, messages, celebrations, gallery, contact, plan a visit) | Tested (browser) / Needs setup for live data | Shows real published data; empty states otherwise. |
| Visitor registration, prayer requests, event registration | Tested (browser + rules) / Needs setup | |
| Sharing (WhatsApp, Facebook, copy link, device share) | Implemented | Standard share links; not tested against the real apps. |
| Sign-in, sign-out, password reset, member registration, approval | Tested (browser + rules) / Needs setup | Email verification is sent but not required. |
| Owner bootstrap | Tested (rules) | Manual console step by design. |
| Roles and permissions, organisation and branch isolation | Tested (rules) | 24 rule tests, all passing in CI. Branch/org checks tested for members and pastoral only; more cases would be wise. |
| Branches | Tested (browser) | |
| Departments, multiple memberships, mini-portals (members, announcements, discussions, tasks, rosters, meetings, documents) | Partial | Browser-tested for opening and navigation; discussion and roster access rules only partly rule-tested. Documents are links only. |
| Members and directory | Tested (browser) | Search is over loaded records (50 at a time), not whole-database search. Member-to-member directory is **not built**: members cannot see other members. |
| Member self-service | Tested (browser) | |
| Services, programme, events | Tested (browser) | Weekly recurrence is a weekly rule, not generated individual dates. |
| Attendance: manual, QR, CSV import, duplicate prevention, reports, absence review | Tested (QR/duplicate in rules; desk in browser) | Kiosk mode and hardware check-in are **not built**. Reports use the latest 2,000 records. |
| Visitors and follow-up workflow | Tested (browser) | Convert to member included. |
| Pastoral care | Partial | Restricted records exist; access tested in rules. No confidential-attachment support. |
| Birthdays | Tested (unit + rules) | Public greeting needs member consent and admin publish. |
| Finance: chart of accounts, drafts, approval, reversal, reports, budgets, receipts | Tested (rules + unit + browser) | Approval enforced by database rules (two-person, limit). No bank reconciliation, no server-side totals; reports capped at 5,000 entries. Pledges are recorded as ordinary entries, with no pledge tracking. |
| Announcements | Tested (browser) | |
| Department discussions | Partial | Works; moderation = leaders can delete; no reporting flow for discussions. |
| Private messaging | Partial | One-to-one only, opt-in listing; report button. No group chats, no read receipts. |
| In-app notifications | Partial | Tasks, assignments, rosters, approvals. Not meeting reminders or event updates. |
| Push, email, SMS notifications | Not built | Push needs extra setup; SMS paid. |
| Media gallery and Cloudinary | Needs setup | Public images only, approval before display. |
| Private documents / file storage | Disabled | Needs Firebase Storage (paid Blaze plan). |
| Dashboards | Tested (browser) | Real counts; no charts beyond tables. |
| Audit log | Partial | See Security for limits. |
| Data export | Implemented | CSV for lists; export is itself audit-logged. |
| Backups | Not built | Free plan has none. See Backup guide. |
| CI/CD (lint, types, unit, rules, browser, build, Pages deploy) | Tested | All green at handover. |

## Test results at handover
- Type check, lint, production build: pass.
- Unit tests: 19 pass.
- Firestore security rules: 24 pass (Firebase emulator, GitHub Actions).
- Browser tests: 13 pass against an in-memory fake backend (so they verify screens and flows, **not** real Firebase or rules).
- Not done: manual testing with a real Firebase project, real devices, accessibility audit with a screen reader, load testing, an independent security review (one was started and could not finish).

## Accessibility
An automated axe scan (WCAG 2.x A and AA, serious and critical issues) runs in the browser tests on the main public pages and portal pages and currently passes. Automated scans find only part of the problems. A keyboard-only and screen-reader walkthrough on real devices has **not** been done.

## Privacy page and consent
The Privacy page describes what the forms collect and who sees it, from how the site actually works. It is not legal advice and does not claim compliance with any law. The church should add its own approved notice under Church settings and take professional advice (see SECURITY.md).

## Added after the redesign brief
- **Keyboard test:** an automated browser test now checks the skip link, visible focus on the first 14 Tab stops of the home page, the phone menu and a form, using only the keyboard. This is not a screen-reader test; a person using a real screen reader has still not tried the site.
- **Backup check:** Church settings can compare a downloaded backup file with the data now in the app. It cannot restore data (posted finance entries can never be recreated from the app).
- **Data protection review pack:** `docs/DATA_PROTECTION_REVIEW.md` describes the data held, who sees it and the open questions for a professional. It is not a legal review.
- **Rosters:** leaders see how many people confirmed, declined or asked for a substitute, with a warning when action is needed; each person sees "My coming duties". Leaders are not sent a notification when someone declines, because the security rules only let leaders create notifications.
- **Check-in desk:** larger rows and buttons for use on a phone or tablet, and a live "present" count.
