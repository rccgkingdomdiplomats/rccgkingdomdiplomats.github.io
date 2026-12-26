# Setup guide

Written for someone who is not a developer. Allow about an hour. Nothing here needs a bank card.

## Part A - What you need

| Item | Purpose | Cost |
|---|---|---|
| GitHub account (you have the repository) | Stores the code and publishes the website | Free |
| Google account for Firebase | Sign-in and database | Free (Spark plan) |
| Cloudinary account (optional) | Public pictures such as posters and the gallery | Free plan |
| A computer with [Node.js 22](https://nodejs.org) and a code editor (VS Code) | Only for local testing | Free |

Do **not** add a bank card or upgrade Firebase to Blaze. Nothing in this system needs it.

## Part B - GitHub

1. Open https://github.com/rccgkingdomdiplomats/rccgkingdomdiplomats.github.io
2. **Settings -> Pages -> Build and deployment -> Source: GitHub Actions.**
   - On GitHub Free, Pages only works for **public** repositories. If you keep it private you need a paid GitHub plan, or use Firebase Hosting (Part J). The code contains no secrets, so a public repository is safe, but that decision is yours.
3. **Settings -> Secrets and variables -> Actions -> Variables tab -> New repository variable.** Add one variable for each value you get in Part C and D (names are listed in `.env.example`, for example `VITE_FIREBASE_API_KEY`). These are public identifiers, not passwords.
4. Open the **Actions** tab. Every push to `main` runs the checks and, if they pass, publishes the site. The address appears in the *Deploy website* run and is https://rccgkingdomdiplomats.github.io/
5. Custom domain (optional): Settings -> Pages -> Custom domain, then follow GitHub's DNS instructions.

## Part C - Firebase

1. Go to https://console.firebase.google.com and click **Create a project**. Name it, for example, `rccg-kingdom-diplomats`. Turn Google Analytics off.
2. **Build -> Authentication -> Get started -> Email/Password -> Enable -> Save.**
2b. To allow **Continue with Google**: Authentication -> Sign-in method -> **Google** -> Enable -> choose a support email -> Save. A Google account that signs in for the first time becomes a *pending* application like any other, and an administrator must still approve it.
3. **Build -> Firestore Database -> Create database.** Choose **production mode** and a nearby region (for Nigeria, `europe-west1` or `europe-west2` are the closest commonly offered; the choice cannot be changed later).
4. **Project settings (gear icon) -> Your apps -> Web (`</>`) -> register the app.** Copy the config values: `apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`. Enter them as the GitHub variables from Part B, and (for local work) in `.env`. (This project already contains this church's values as defaults, so the variables are optional.)
5. **Authentication -> Settings -> Authorized domains -> Add** `rccgkingdomdiplomats.github.io` (and your custom domain if any).
6. Publish the security rules and indexes (needed once, and after any change to the rules). On your computer, in the project folder:
   ```bash
   npm install
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
   ```
   Indexes take a few minutes to build. Until they finish some lists show an error saying an index is needed.
7. Optional but recommended, to reduce spam on the public forms: **App Check -> Apps -> your web app -> reCAPTCHA v3**, register a key, put the *site key* in `VITE_FIREBASE_APPCHECK_KEY`, and only after confirming the site still works, choose *Enforce* for Firestore.

### No computer needed: publishing the rules from the browser

You can do step 6 above without any command line, in either of two ways.

**Easiest (once, by hand):** Firebase console -> Firestore Database -> **Rules** tab -> delete everything -> open `firestore.rules` on GitHub, click *Copy raw file*, paste it in -> **Publish**. Repeat whenever `firestore.rules` changes. Indexes: Firestore Database -> **Indexes** -> *Composite* -> add the ones listed in `firestore.indexes.json` (fields in order; the first is `organizationId` ascending), or open a page that needs one: the browser's developer console shows a link that creates it.

**Automatic:** the repository has a workflow that publishes both files whenever they change. It needs one secret: Firebase console -> Project settings (gear) -> **Service accounts** -> **Generate new private key** (downloads a JSON file). In GitHub: Settings -> Secrets and variables -> Actions -> **Secrets** -> New repository secret named `FIREBASE_SERVICE_ACCOUNT`, paste the whole file contents. Then Actions -> *Publish database rules* -> Run workflow. Treat that file like a password: never post it in chat or commit it, and delete it from your downloads afterwards. If the run reports a permissions error, enable the *Firebase Rules API* and *Cloud Firestore API* for the project in Google Cloud Console.

## Part D - Cloudinary (optional)

Without it everything works except picture uploads (you can still paste links to pictures).

1. Sign up at https://cloudinary.com. On the dashboard note the **Cloud name**.
2. **Settings -> Upload -> Upload presets -> Add upload preset.** Set **Signing mode: Unsigned**, **Folder:** `church`, **Allowed formats:** `jpg,png,webp`, **Max file size:** 3 MB, then save and note the preset name.
3. Set `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` (GitHub variables, and `.env` locally).

**Unsigned versus signed.** An unsigned preset lets anyone who knows its name upload to your account, which is why it is limited to small images in one folder. Anything uploaded is reachable by anyone with its link. Use it only for pictures you are happy to show publicly. Never upload identity documents, receipts or member records. Signed (private) uploads need a server holding your API secret and are not part of this free setup. Never put the API secret in this project.

## Part E - Run it on your computer (optional)

```bash
git clone https://github.com/rccgkingdomdiplomats/rccgkingdomdiplomats.github.io
cd rccgkingdomdiplomats.github.io
npm install
cp .env.example .env      # open .env and paste the values
npm run dev               # open the address it prints
npm test                  # unit tests
npm run build             # production build into dist/
```

## Part F - First church setup

1. **Create the Owner (once, by hand - this is deliberate).** In the Firebase console:
   1. Authentication -> Users -> **Add user**: your email and a strong password.
   2. Copy that user's **User UID**.
   3. Firestore Database -> **Start collection** `users` -> Document ID = the UID, with these fields (all type *string* unless noted):
      `organizationId` = `kingdom-diplomats`, `email` = your email, `displayName` = your name, `status` = `active`, `role` = `owner`, `branchId` = `main`, `memberId` = (empty), `branchIds` (*array*) = empty.
   Nobody can make themselves Owner through the website; this console step is the only way.
2. Open the website, **Sign in**, then **Portal -> Run first-time setup**. Confirm the church name, first branch (`Main Branch`) and address. This creates the organisation, branch and public website record.
3. **Church settings:** fill in about, vision, mission, leadership, contact details, colours. The logos and the Facebook, Instagram and Threads links are already filled in.
4. **Finance -> Accounts -> Create standard chart of accounts** (once).
5. **Departments, Services, Events, Announcements:** see the Admin guide.
6. **Branches:** add further branches under Branches. People who register choose a branch; administrators then approve them.

## Part G - Troubleshooting

| Symptom | Cause and fix |
|---|---|
| "Sign-in is not available yet" | Firebase values missing. Check the GitHub variables, then re-run the *Deploy website* workflow. |
| `auth/unauthorized-domain` | Add the website address in Authentication -> Settings -> Authorized domains. |
| "You do not have permission" | Rules not deployed, or the person's account is not active or lacks the role. Redeploy rules; check Accounts. |
| "The database needs an index" | Run the deploy command in Part C step 6 and wait a few minutes. |
| Blank page or missing styles on GitHub Pages | Pages source must be *GitHub Actions*. The site uses `#` addresses so deep links work. |
| Pictures will not upload | Cloudinary variables missing, or file over 3 MB, or preset not *Unsigned*. |
| Workflow fails on "security-rules" | Open the run log: a rule test failed, so a rule change broke something. Do not publish until fixed. |
| Daily quota message | Spark limits (about 50,000 reads and 20,000 writes per day) were reached. It resets daily; see Part H. |

## Part H - Costs and limits

| Service | Free allowance (approximate; check current Firebase and GitHub pages) | What would need billing |
|---|---|---|
| GitHub Pages | Public repos, 1 GB site, 100 GB/month bandwidth | Private repos on GitHub Free |
| GitHub Actions | Free minutes for public repos | Heavy use on private repos |
| Firebase Authentication | Email/password users free | Phone (SMS) sign-in |
| Cloud Firestore (Spark) | 1 GiB stored, 50k reads and 20k writes per day | Exceeding quota stops the app until the next day unless you upgrade |
| Cloudinary | Free plan with monthly credits | Heavy traffic or storage |
| Cloud Functions, new Cloud Storage buckets | Not available on Spark | Require Blaze; **not used** by this system |

Quotas are not unlimited. A medium church can reach the daily read limit by loading long lists repeatedly; lists are paged to reduce this. Do not add a billing account without a deliberate decision.

## Part I - Backup and recovery

See [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).

## Part J - Firebase Hosting instead of GitHub Pages

`npm run build`, then `npx firebase-tools deploy --only hosting --project YOUR_PROJECT_ID`. Free tier includes 10 GB storage and 360 MB/day transfer. Add your domain in Hosting -> Add custom domain.

## Part K - Install on a phone, and automatic security updates

- **Android (Chrome):** open the website, wait a few seconds and tap **Install** in the banner (or menu -> *Install app*). **iPhone (Safari only):** tap Share -> **Add to Home Screen**. Turn on airplane mode and open the app: it shows a friendly offline page, and pages you already opened still load. Signed-in data needs a connection.
- When a new version is published a "New version available - Refresh" notice appears.
- **Dependabot** opens weekly pull requests to update libraries, and **CodeQL** scans the code. In GitHub: Settings -> *Code security* -> turn on *Dependabot alerts*, *Secret scanning* and *Push protection*. Merge Dependabot pull requests only when the checks show a green tick.

## Part L: Email from the Plan a visit and Contact forms (FormSubmit)

Both public forms email `rccgkingdomdiplomats@gmail.com` and copy `babatundeawoyemi91@gmail.com` through FormSubmit (formsubmit.co). Nothing needs installing.

1. Open the live site, fill in the **Plan a visit** form once with your own details and send it.
2. FormSubmit emails `rccgkingdomdiplomats@gmail.com` a one-time **Activate Form** message (check Spam). Click the button in it. Until this is done, no messages are delivered.
3. Send the form again. Both inboxes should receive it. The Contact form uses the same address, so it needs no second activation.

Visitor details are also saved in the portal when a branch exists. The email is sent first, so a visit is never lost if the portal save fails. Prayer requests are not emailed; they stay private to the pastoral team in the portal.
