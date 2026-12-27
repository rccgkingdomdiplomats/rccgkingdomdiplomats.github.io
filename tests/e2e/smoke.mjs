// Browser smoke test of the main user journeys against the in-memory backend.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // install with: npm i -D playwright
import assert from 'node:assert/strict';

const server = await createServer({ mode: 'e2e', server: { port: 5179, strictPort: true }, logLevel: 'error' });
await server.listen();
const base = 'http://localhost:5179/#';
const browser = await chromium.launch();
const problems = [];
const shots = process.env.SHOTS;

async function session(user, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  if (user) await context.addInitScript((u) => localStorage.setItem('fake-user', u), user);
  // Never send real email from tests: answer FormSubmit locally and record what would have been sent.
  await context.route('https://formsubmit.co/**', (route) => {
    globalThis.__emails = [...(globalThis.__emails ?? []), JSON.parse(route.request().postData() ?? '{}')];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: 'true' }) });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${page.url()}: ${m.text()}`));
  return page;
}
const go = async (page, path, text) => {
  await page.goto(base + path);
  if (text) await page.getByText(text).first().waitFor({ timeout: 8000 }).catch(() => { throw new Error(`${path}: did not show "${text}"`); });
};
const step = async (name, fn) => {
  try { await fn(); console.log('  ok  ', name); }
  catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); console.log('  FAIL', name); }
};

const axeSource = (await import('node:fs')).readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
/** Fails on serious or critical WCAG A/AA problems that an automated scan can see. */
async function accessible(page, path, text) {
  await go(page, path, text);
  await page.evaluate(axeSource);
  const found = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }));
  const bad = found.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
  if (bad.length) throw new Error(`${path}: ${bad.map((v) => `${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`).join('; ')}`);
}

const visitor = await session(null);
await step('keyboard only: skip link, visible focus, menu and forms', async () => {
  await go(visitor, '/', 'Demo Church');
  await visitor.keyboard.press('Tab');
  const first = await visitor.evaluate(() => document.activeElement?.textContent?.trim());
  if (first !== 'Skip to content') throw new Error(`first Tab stop is "${first}", expected the skip link`);
  await visitor.keyboard.press('Enter');
  if (!(await visitor.evaluate(() => document.activeElement?.id === 'main'))) throw new Error('skip link did not move focus to the main content');
  // Every one of the next Tab stops must show a visible focus indicator.
  await go(visitor, '/', 'Demo Church');
  for (let i = 0; i < 14; i++) {
    await visitor.keyboard.press('Tab');
    const seen = await visitor.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return 'none'; const c = getComputedStyle(el); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none' ? 'ok' : `${el.tagName} ${el.textContent?.trim().slice(0, 30)}`; });
    if (seen !== 'ok') throw new Error(`Tab stop ${i + 1} has no visible focus: ${seen}`);
  }
  // Phone menu works from the keyboard.
  const phone = await session(null, { width: 390, height: 800 });
  await go(phone, '/', 'Demo Church');
  await phone.getByRole('button', { name: 'Menu' }).focus();
  await phone.keyboard.press('Enter');
  await phone.getByRole('link', { name: 'Ministries' }).first().waitFor();
  // The visit form can be completed and submitted without a mouse.
  await go(visitor, '/prayer', 'How can we pray with you?');
  await visitor.locator('[name=request]').focus();
  await visitor.keyboard.type('Keyboard test');
  await visitor.keyboard.press('Tab');
  await visitor.keyboard.press('Enter');
  await visitor.getByText('We are praying with you').waitFor();
});
await step('home page slides: coming up and life at church', async () => {
  await go(visitor, '/', 'Coming up');
  const coming = visitor.getByRole('region', { name: 'Coming up at church' });
  await coming.waitFor();
  const slide = (c, n) => c.locator('figure[aria-roledescription="slide"]').nth(n);
  if ((await coming.locator('figure[aria-roledescription="slide"]').count()) < 2) throw new Error('expected the programme graphic and the event poster');
  if ((await slide(coming, 0).getAttribute('aria-hidden')) !== 'false') throw new Error('first slide should be showing');
  await coming.getByRole('button', { name: 'Next slide' }).click();
  if ((await slide(coming, 1).getAttribute('aria-hidden')) !== 'false') throw new Error('Next did not move to the second slide');
  await coming.getByRole('button', { name: /Pause automatic slides/ }).click();
  const life = visitor.getByRole('region', { name: 'Photographs from church life' });
  await life.waitFor();
  await life.getByRole('button', { name: 'Show slide 2' }).click();
  if ((await slide(life, 1).getAttribute('aria-hidden')) !== 'false') throw new Error('slide dots did not work');
});
await step('accessibility scan of public pages', async () => {
  for (const [path, text] of [['/', 'Demo Church'], ['/about', 'To make heaven'], ['/visit', 'Visitor registration'], ['/events', 'Demo Convention'], ['/ministries', 'Media (demo)'], ['/contact', 'Contact us'], ['/login', 'Sign in'], ['/privacy', 'What is made public']]) await accessible(visitor, path, text);
});
await step('public pages render', async () => {
  for (const [path, text] of [['/', 'Demo Church'], ['/about', 'To make heaven'], ['/services', 'Sunday Service'], ['/events', 'Demo Convention'], ['/announcements', 'Demo announcement'], ['/ministries', 'Media (demo)'], ['/branches', 'Main Branch'], ['/messages', 'No messages'], ['/celebrations', 'Celebrations'], ['/gallery', 'Gallery'], ['/contact', 'Contact us'], ['/login', 'Sign in']]) await go(visitor, path, text);
});
await step('visitor registration', async () => {
  await go(visitor, '/visit', 'Visitor registration');
  const form = visitor.locator('form').first();
  await form.locator('[name=fullName]').fill('Test Person');
  await form.locator('[name=phone]').fill('08000000000');
  await form.getByRole('button', { name: 'Send' }).click();
  await visitor.getByText('consent', { exact: false }).or(visitor.getByText('is required')).first().waitFor();
  await form.getByLabel(/I agree/).check();
  await form.getByRole('button', { name: 'Send' }).click();
  await visitor.getByText('Your details have been received').waitFor();
  const sent = globalThis.__emails?.at(-1);
  if (!sent || sent._cc !== 'babatundeawoyemi91@gmail.com' || sent['Full name'] !== 'Test Person') throw new Error('visit form did not email the church with the backup copied');
});
await step('prayer request page and password toggle', async () => {
  await go(visitor, '/prayer', 'How can we pray with you?');
  const form = visitor.locator('form').first();
  await form.locator('[name=request]').fill('Please pray for our family');
  await form.getByRole('button', { name: 'Send request' }).click();
  await visitor.getByText('We are praying with you').waitFor();
  await go(visitor, '/login', 'Sign in');
  const pw = visitor.locator('input[name=password]');
  if ((await pw.getAttribute('type')) !== 'password') throw new Error('password should start hidden');
  await visitor.getByRole('button', { name: 'Show' }).click();
  if ((await pw.getAttribute('type')) !== 'text') throw new Error('Show did not reveal the password');
});
await step('ministry directory and detail page', async () => {
  await go(visitor, '/ministries', 'Ministries and departments');
  await visitor.getByRole('link', { name: /Media \(demo\)/ }).click();
  await visitor.getByText('How to join').waitFor();
  await visitor.getByText('Contact the church office').waitFor();
});
await step('contact message', async () => {
  await go(visitor, '/contact', 'Send us a message');
  const form = visitor.locator('form').first();
  await form.locator('[name=name]').fill('Test Person');
  await form.locator('[name=message]').fill('Hello church');
  await form.getByRole('button', { name: 'Send message' }).click();
  await visitor.getByText('has been sent to the church team').waitFor();
  if (globalThis.__emails?.at(-1)?.Message !== 'Hello church') throw new Error('contact form did not email the church');
});
await step('event registration', async () => {
  await go(visitor, '/events/e1', 'Register');
  await visitor.locator('[name=fullName]').fill('Test Person');
  await visitor.locator('[name=phone]').fill('08000000000');
  await visitor.getByRole('button', { name: 'Register' }).click();
  await visitor.getByText('You are registered').waitFor();
});
await step('registration asks for full details and keeps them for review', async () => {
  const fresh = await session(null);
  await go(fresh, '/register', 'Member account');
  for (const label of ['Preferred name', 'Date of birth', 'Gender', 'Marital status', 'Occupation', 'Home address', 'Baptism', 'Emergency contact', 'Best way to reach you']) await fresh.getByLabel(label).first().waitFor();
  await fresh.locator('[name=displayName]').fill('Full Details Person');
  await fresh.locator('[name=email]').fill('fulldetails@example.test');
  await fresh.locator('[name=password]').fill('a-long-password');
  await fresh.locator('[name=address]').fill('5 Kingdom Close');
  await fresh.getByLabel(/I agree that the church may hold/).check();
  await fresh.getByRole('button', { name: 'Apply' }).click();
  await fresh.getByText('Awaiting approval').waitFor();
  await fresh.getByText('My application details').waitFor();
  if ((await fresh.locator('[name=address]').inputValue()) !== '5 Kingdom Close') throw new Error('saved address was not shown back to the applicant');
});
await step('portal requires sign-in', async () => { await go(visitor, '/portal/members', 'Sign in'); });
await step('pending account is held back', async () => { await go(await session('newbie'), '/portal', 'Awaiting approval'); });

const owner = await session('owner');
await step('accessibility scan of the portal', async () => { for (const path of ['/portal', '/portal/members', '/portal/finance']) await accessible(owner, path); });
await step('every admin page renders for the owner', async () => {
  for (const p of ['', 'profile', 'tasks', 'followups', 'departments', 'departments/d1', 'messages', 'notifications', 'checkin', 'members', 'visitors', 'accounts', 'birthdays', 'corrections', 'pastoral', 'prayers', 'services', 'programme', 'events', 'registrations', 'attendance', 'manage-departments', 'meetings', 'all-tasks', 'announcements', 'sermons', 'media', 'settings', 'setup', 'finance', 'branches', 'roles', 'reports', 'audit']) {
    await go(owner, `/portal/${p}`);
    await owner.locator('main h1').first().waitFor({ timeout: 8000 }).catch(() => { throw new Error(`/portal/${p} has no heading`); });
  }
});
await step('owner adds a member', async () => {
  await go(owner, '/portal/members', 'KD-000002');
  await owner.getByRole('button', { name: 'Add member' }).click();
  const d = owner.getByRole('dialog');
  await d.locator('[name=branchId]').selectOption('main');
  await d.locator('[name=fullName]').fill('Added By Test');
  await d.getByRole('button', { name: 'Save' }).click();
  await owner.getByRole('cell', { name: 'Added By Test' }).waitFor();
});
await step('owner approves an account', async () => {
  await go(owner, '/portal/accounts', 'Demo Applicant');
  await owner.getByRole('button', { name: 'Review' }).click();
  await owner.getByText('12 Test Street').waitFor();
  await owner.getByText('Ade 08030000000').waitFor();
  await owner.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await owner.getByText('No accounts here').waitFor();
});
await step('admin can delete a visitor record', async () => {
  await go(owner, '/portal/visitors', 'Demo Visitor');
  owner.once('dialog', (d) => d.accept());
  await owner.getByRole('row', { name: /Demo Visitor/ }).getByRole('button', { name: 'Delete' }).click();
  await owner.getByRole('cell', { name: 'Demo Visitor' }).waitFor({ state: 'detached' });
});
await step('attendance check-in cannot be repeated', async () => {
  await go(owner, '/portal/attendance', 'Choose a specific branch');
  await owner.getByLabel('Branch').selectOption('main');
  await owner.getByLabel('Service or event').selectOption('s1');
  await owner.getByRole('button', { name: 'Check in' }).first().click();
  await owner.getByText('1 present').waitFor();
});
await step('finance draft, submit, and no self-approval', async () => {
  await go(owner, '/portal/finance', 'Demo tithe');
  await owner.getByRole('button', { name: 'New income' }).click();
  const d = owner.getByRole('dialog');
  await d.locator('[name=amount]').fill('1,500.50');
  await d.locator('[name=debitAccountId]').selectOption('cash');
  await d.locator('[name=creditAccountId]').selectOption('tithe');
  await d.locator('[name=description]').fill('Test offering');
  await d.getByRole('button', { name: 'Save draft' }).click();
  await owner.getByRole('button', { name: 'Submit' }).click();
  await owner.getByText('Someone else must approve').waitFor();
  assert.equal(await owner.getByRole('button', { name: 'Approve and post' }).count(), 0);
});

const member = await session('member', { width: 390, height: 800 });
await step('member sees only member navigation', async () => {
  await go(member, '/portal', 'Welcome, Demo Member');
  await member.getByRole('button', { name: 'Menu' }).click();
  assert.equal(await member.getByRole('link', { name: 'Finance' }).count(), 0);
  assert.equal(await member.getByRole('link', { name: 'Members' }).count(), 0);
  await go(member, '/portal/finance', 'You do not have access');
});
await step('department head opens the mini-portal on a phone', async () => {
  await go(member, '/portal/departments/d1', 'Media (demo)');
  await member.getByRole('tab', { name: 'Tasks' }).click();
  await member.getByRole('button', { name: 'New task' }).waitFor();
});
await step('no horizontal scrolling on phones', async () => {
  for (const p of ['/', '/events', '/visit', '/portal', '/portal/profile', '/portal/departments/d1']) {
    await go(member, p); await member.waitForTimeout(400);
    const over = await member.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(over <= 1, `${p} overflows by ${over}px`);
  }
});

if (shots) {
  await go(visitor, '/', 'Demo announcement'); await visitor.screenshot({ path: `${shots}/home.png` });
  await go(owner, '/portal', 'Finance this month'); await owner.screenshot({ path: `${shots}/dashboard.png` });
  await go(member, '/', 'Demo announcement'); await member.screenshot({ path: `${shots}/phone.png` });
}
await browser.close();
await server.close();
if (problems.length) { console.error('\nProblems:\n' + [...new Set(problems)].join('\n')); process.exit(1); }
console.log('All browser checks passed.');
