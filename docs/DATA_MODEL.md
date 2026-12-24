# Data model (Firestore)

Every record has `organizationId`; branch-owned records also have `branchId`. Dates are `YYYY-MM-DD` strings (church time, Africa/Lagos); times of events are server timestamps (`createdAt`, `at`). Money is integer kobo.

| Collection | Purpose | Who reads | Who writes |
|---|---|---|---|
| `users/{uid}` | Login account: role, status, branches, linked `memberId` | Self; `users.view` in scope | Self (name, phone); `users.manage` |
| `directory/{uid}` | Opt-in name list for messaging | Org members | Self |
| `organizations`, `publicSite/{org}` | Church identity; public website text | publicSite: everyone | `settings.manage` (organization: owner creates) |
| `branches` | Branches | Public if `public`, else org members | `branches.manage` |
| `members` | Membership records | Self; `members.view` in scope | `members.create/update` (self: contact and consent only) |
| `correctionRequests` | Profile correction requests | Staff; requester | Member creates; staff update |
| `visitors`, `followUps` | Visitors and contact history | `visitors.view`; assignee | Public creates (restricted); follow-up staff and assignee |
| `prayerRequests`, `pastoralCare` | Confidential pastoral data | `pastoral.view` | Public creates prayer request; `pastoral.manage` |
| `departments`, `departmentMemberships` (id = dept_member) | Units and their members | Org members (public if flagged); memberships: self, leaders, managers | `departments.manage` |
| `threads`, `posts`, `departmentResources`, `rosters`, `rosterResponses`, `tasks`, `meetings`, `meetingNotes` | Department work | Department members (rosters: published only; notes: leaders) | Members/leaders as appropriate |
| `services`, `serviceAssignments`, `events`, `eventRegistrations`, `sermons` | Programme | Public if `published` | `services.manage`, `events.manage`, `communications.publish`; registrations: public create |
| `attendance` (id = service_date_person), `checkinCodes` | Attendance | `attendance.view`; own records | `attendance.record`; member self check-in with valid code |
| `announcements` | Notices by audience | Per audience | `communications.publish`; department leaders (own department) |
| `birthdayPublications/{memberId}` | Consented public greetings | Everyone | `communications.publish`, only with consent |
| `mediaAssets` | Public images | Approved: everyone | `media.manage` creates; `communications.publish` approves |
| `conversations/{id}/messages`, `messageReports` | Private messages | Participants only; reports: `users.manage` | Participants |
| `notifications` | In-app notices | Recipient | Staff create; recipient marks read |
| `financialAccounts`, `financialTransactions`, `budgets`, `financeSettings` | Ledger | `finance.view` | See Security: draft, submit, approve, reverse |
| `auditLogs` | Audit trail | `audit.view` | Create only |

Indexes are in `firestore.indexes.json` (generated). Lists are paged 50 at a time; a few reports read up to 2,000 to 5,000 records and warn when truncated. Records are retained until deleted by an administrator; decide a retention policy with professional advice.
