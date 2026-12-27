# Administrator guide

Sign in, then choose **My portal**. The menu on the left shows only what your role allows. Anything you cannot do is also refused by the database, not just hidden.

**Branch selector (top of the page).** Owners and general administrators can view *All branches* or one branch. Branch administrators only see their own branch. Choose a specific branch before recording attendance, or when adding records that belong to a branch.

## Roles
Open **Roles** to see the table of what each role may do. You can only give out roles beneath your own, and nobody can create an Owner from the website. Department heads and assistants get their powers from the department (below), not from a role. The Owner can give one person an extra permission on the **Accounts** screen.

## People
- **Approving registrations.** Accounts -> *Awaiting approval* -> **Review**. Choose status *Active*, a role (normally *Member*), the home branch, and either link an existing member record or *Create a new member record*. Rejecting or disabling an account is done the same way. The person is notified.
- **Members.** Add, edit, search and export (CSV). Setting a member to *archived* needs the archive permission. Every change is written to the Audit log (field names, not contents).
- **Corrections.** Members can request corrections from their profile; they appear under *Corrections*. Make the change in Members, then mark the request done.
- **Visitors.** Visitors register on the website (*Plan a visit*) or you add them. Open **Follow-up** on a visitor to log a contact, set the status and next date, and (with permission) **Convert to member**. To assign a visitor, edit it and choose *Assigned to* (people with accounts); they are notified and see it under *My follow-ups*. Visitors who did not consent are flagged.
- **Pastoral care and Prayer requests.** Visible only to pastors, senior pastors and the Owner. Prayer requests sent from the website are readable only there.

## Church structure
- **Branches** (Owner / general administrator): add a branch and choose whether it is shown publicly.
- **Departments:** create departments (*Departments* menu), then **Open** one. In its portal, administrators and department heads can add or remove members and set heads (**Members** tab), post announcements, hold discussions, assign tasks, publish duty rosters, schedule meetings and add document links. A person may belong to many departments. Members of a department see only their departments.
- **Duty rosters:** create a roster, add people and duties, then **Publish**. Those named are notified and can confirm, decline or ask for a substitute.

## Services, events and the website
- **Services:** weekly or one-time. Tick *Publish* for it to show on the public site. **Programme** records the theme, preacher and who does what on a given date.
- **Events:** tick *Publish* and *Allow online registration* to show the event and accept sign-ups; see sign-ups under **Registrations**.
- **Announcements:** choose the audience (public, all members, branch, or a department) and publish date and expiry.
- **Sermons**, **Gallery** (pictures are *Pending* until someone with publish rights clicks *Approve*), and **Church settings** (name, text, colours, contact and social links).
- **Birthdays:** shows today and the next 30 days from member records. A greeting is shown publicly only if the member agreed *and* you click **Publish greeting**; only name and day/month (and a photo only if separately permitted) are shown.

## Attendance
1. *Attendance -> Check-in desk*, choose date and service.
2. **Check in** people (search by name, number or phone), or **Show QR self check-in** so members signed in on their phones scan it (valid 4 hours), or import a CSV with a `memberNumber` column.
3. Duplicates are refused. **Reports** gives totals by service and month, visitor and returning-visitor counts, individual history, and CSV export. **Absence review** lists members who missed the last N recorded services and can create a follow-up task; a missed service is not treated as disengagement.

## Finance
Separate people should do each step.
1. *Finance -> Accounts -> Create standard chart of accounts* (once). Add or rename accounts as needed.
2. *Transactions -> New income / expense / transfer / journal.* Amounts are in naira (stored in kobo). This saves a **draft**.
3. The person who created it **Submits** it. A *different* authorised person **Approves and posts** it (the same person is refused). Entries above the approval limit need the Owner or Finance Administrator; they can change the limit with *Approval limit*.
4. Posted entries cannot be edited or deleted. To correct one, **Reverse** it (creates a mirrored draft that goes through the same approval).
5. **Reports:** income and expenditure, balances, cashbook, budget versus actual, by department, by project/fund; month, quarter or year; print or export. **Budgets** sets annual amounts per category.
Receipts: *Receipt* on a posted entry, then Print.

## Meetings and tasks
*Meetings* and *All tasks* are for church-wide work; department leaders do the same inside their portal. Assignees see their items in *My tasks*. Meeting notes (button *Notes*) are visible only to meeting managers and the department head.

## Audit log
*Audit log* lists who did what and when. It cannot be edited from the app.

## Who can do what (summary)
Owner: everything, including settings, roles, audit. General/super administrator: people, structure, content (not finance or pastoral). Branch administrator: the same, for their branch only. Pastors: pastoral care and viewing people. Finance roles: finance only. Department heads: their department only. Members: their own profile, departments, tasks, messages.

## Home page slides (photos and programme graphics)

**"Life at church" photo slides**
1. Portal → Communication → **Gallery**. Tick "Show in the home page photo slides", then choose one or many photos (you can select several at once) and upload.
2. Photos start as **pending**. Someone with publishing permission clicks **Approve**. Only approved photos appear on the website.
3. To take a photo out of the home slides but keep it in the gallery, use **Remove from home slides**. The newest 12 photos are shown.

**"Coming up" programme and event graphics**
- **Sunday programme graphic:** Portal → Church operations → **Programme**. Create or edit the programme for the date, upload your graphic in **Programme graphic**, and tick **Publish**. It shows on the home page until that date has passed.
- **Event graphic:** Portal → Church operations → **Events**. Upload the **Public poster** and publish the event. It shows in the same slides until the event date.
- The slides are ordered by date, so the next programme or event comes first. The graphic is shown whole, with the title, date and preacher or venue underneath as text.

Use clear images (JPEG, PNG or WebP). Slides move by themselves every few seconds, stop when someone points at them, and have Pause, Previous and Next buttons. They do not move on devices set to reduce motion.

## Registration details and deleting records

**What applicants can add.** The Create account form asks for full name, phone, branch, preferred name, date of birth, gender, marital status, occupation, home address, baptism status and date, emergency contact and preferred way to be reached. Everything except name, email, password and consent is optional. While an application waits, the applicant can open "My application details" on the waiting screen and change any of it. Once you approve, they can no longer edit the application. Open **Accounts** to review it; when you create the member record, these details are copied onto it.

**Deleting and clearing.** Owners, super admins and general admins hold the `records.delete` permission.
- **Accounts:** a pending or rejected application can be deleted. The person's Firebase sign-in is not removed by this; remove it in the Firebase console (Authentication) if you want them fully gone.
- **Members:** can be deleted only if no login is linked to them. For people who left, archiving is usually better.
- **Visitors:** deleting a visitor also deletes their follow-up notes.
- **Also deletable:** events, departments (ministries), prayer requests, pastoral records and correction requests, by the roles that manage them.
- **Clearing a detail:** empty the field and save. Image fields have a "Remove picture" button.
- Every deletion asks for confirmation and is recorded in the audit log.

**You must publish the updated `firestore.rules`** (Firestore → Rules, or the "Publish database rules" workflow) before registration details and deleting work on the live site.
