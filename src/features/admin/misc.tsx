import { useState } from 'react';
import { useSession, useChurch } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, orgWhere, useAction, useDoc, useList } from '@/services/data';
import { uploadImage, uploadsConfigured } from '@/services/cloudinary';
import { env } from '@/config/env';
import { churchDefaults } from '@/config/church.config';
import permissions from '@/config/permissions.json';
import { roleLabel } from '@/config/permissions';
import { Form, type Field } from '@/components/Form';
import { useBranches } from '@/components/Resource';
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHeader, Success, Table, Tabs } from '@/components/ui';
import { Calendar } from '@/components/Calendar';
import { daysUntilBirthday } from '@/utils/birthdays';
import { download } from '@/utils/csv';
import { compareBackup, validateBackup, type BackupComparison, type BackupFile } from '@/utils/backup';
import { formatDate, today } from '@/utils/format';
import type { Row } from '@/services/types';

export function Birthdays() {
  const session = useSession();
  const [view, setView] = useState('upcoming');
  const members = useList('members', { where: session.scope, orderBy: ['fullName', 'asc'], limit: 1000 });
  const published = useList('birthdayPublications', { where: orgWhere });
  const now = today();
  const withDob = members.rows.filter((m) => m.dob && m.status !== 'archived').map((m) => ({ ...m, days: daysUntilBirthday(m.dob, now) }) as Row).sort((a, b) => a.days - b.days);
  const toggle = useAction(async (m: Row) => {
    if (published.rows.some((p) => p.id === m.id)) await backend.remove('birthdayPublications', m.id);
    else {
      await backend.set('birthdayPublications', m.id, {
        organizationId: m.organizationId, branchId: m.branchId, name: m.preferredName || m.fullName,
        month: Number(m.dob.slice(5, 7)), day: Number(m.dob.slice(8, 10)), photoUrl: m.publishPhoto ? m.photoUrl ?? '' : '',
      });
    }
    await audit(session.profile!, 'birthdayPublications.toggle', m.id);
  });
  const list = view === 'today' ? withDob.filter((m) => m.days === 0) : withDob.filter((m) => m.days <= 30);
  return (
    <>
      <PageHeader title="Birthdays" description="Nothing is public until the member agrees and an administrator publishes it. Birth years are never published." />
      <Tabs value={view} onChange={setView} tabs={[['today', 'Today'], ['upcoming', 'Next 30 days'], ['calendar', 'Calendar']]} />
      <ErrorNote error={members.error ?? toggle.error} />
      {members.isLoading ? <Loading /> : view === 'calendar'
        ? <Calendar items={withDob.flatMap((m) => [Number(now.slice(0, 4)), Number(now.slice(0, 4)) + 1].map((y) => ({ date: `${y}${m.dob.slice(4)}`, label: m.fullName })))} />
        : list.length === 0 ? <Empty>No birthdays in this period.</Empty> : (
          <Table head={['Name', 'Birthday', 'In', 'Consent', '']} rows={list.map((m) => ({
            key: m.id, cells: [m.fullName, formatDate(m.dob).slice(0, 5), m.days === 0 ? 'Today' : `${m.days} days`, m.publishBirthday ? 'Yes' : 'No',
              session.can('communications.publish') && m.publishBirthday
                ? <Button variant="secondary" onClick={() => toggle.mutate(m)}>{published.rows.some((p) => p.id === m.id) ? 'Unpublish' : 'Publish greeting'}</Button> : null],
          }))} />
        )}
    </>
  );
}

export function Media() {
  const session = useSession();
  const me = session.profile!;
  const branches = useBranches();
  const q = useList('mediaAssets', { where: session.scope });
  const [title, setTitle] = useState('');
  const [homepage, setHomepage] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const change = useAction(async ({ m, approved }: { m: Row; approved?: boolean }) => {
    if (approved === undefined) await backend.remove('mediaAssets', m.id);
    else await backend.update('mediaAssets', m.id, { approved });
    await audit(me, approved === undefined ? 'media.delete' : approved ? 'media.publish' : 'media.unpublish', m.id);
  });
  const add = useAction(async (files: File[]) => {
    setBusy(true); setError(null);
    try {
      for (const file of files) {
        const url = await uploadImage(file);
        await backend.set('mediaAssets', backend.newId('mediaAssets'), {
          organizationId: me.organizationId, branchId: session.branch || branches[0]?.id || env.branchId, title: (files.length === 1 && title) || file.name.replace(/\.[^.]+$/, ''),
          url, approved: false, homepage, uploadedBy: me.id, createdAt: backend.now(),
        });
      }
      setTitle('');
    } catch (e) { setError(e); }
    setBusy(false);
  });
  const slideFlag = useAction(async (m: Row) => { await backend.update('mediaAssets', m.id, { homepage: !m.homepage }); });
  return (
    <>
      <PageHeader title="Public gallery" description="Photos from services and church life. Photos marked for the home page appear in the slides there once approved. Public photographs only. Never upload identity documents or private records: anyone with an image link can open it." />
      {session.can('media.manage') && (
        <Card className="mb-4">
          {!uploadsConfigured ? <p className="text-sm">Uploads are off until Cloudinary is configured (see the setup guide).</p> : (
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">Caption<input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={homepage} onChange={(e) => setHomepage(e.target.checked)} /> Show in the home page photo slides</label>
              <input type="file" multiple aria-label="Choose images" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.length && add.mutate([...e.target.files])} />
              {busy && <Loading />}
            </div>
          )}
          <ErrorNote error={error} />
        </Card>
      )}
      <ErrorNote error={q.error ?? change.error} />
      {q.rows.length === 0 ? <Empty>No images yet.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{q.rows.map((m) => (
          <Card key={m.id}>
            <img src={m.url} alt={m.title} className="aspect-video w-full rounded-lg object-cover" />
            <p className="my-2 text-sm">{m.title} <Badge>{m.approved ? 'approved' : 'pending'}</Badge> {m.homepage && <Badge>home slides</Badge>}</p>
            <div className="flex gap-2">
              {session.can('communications.publish') && <Button variant="secondary" onClick={() => change.mutate({ m, approved: !m.approved })}>{m.approved ? 'Unpublish' : 'Approve'}</Button>}
              {session.can('communications.publish') && <Button variant="ghost" onClick={() => slideFlag.mutate(m)}>{m.homepage ? 'Remove from home slides' : 'Add to home slides'}</Button>}
              <Button variant="ghost" onClick={() => confirm('Remove this image from the gallery?') && change.mutate({ m })}>Remove</Button>
            </div>
          </Card>))}
        </div>
      )}
    </>
  );
}

const SETTINGS: Field[] = [
  { name: 'name', label: 'Short name (header)', required: true }, { name: 'fullName', label: 'Full name (footer)' }, { name: 'tagline', label: 'Tagline' },
  { name: 'welcome', label: 'Welcome message', type: 'textarea' }, { name: 'about', label: 'About us', type: 'textarea' },
  { name: 'vision', label: 'Vision', type: 'textarea' }, { name: 'mission', label: 'Mission', type: 'textarea' },
  { name: 'leadership', label: 'Leadership (names and roles, one per line)', type: 'textarea' },
  { name: 'history', label: 'Church history (only if officially approved)', type: 'textarea' },
  { name: 'coreValues', label: 'Core values (only if officially supplied)', type: 'textarea' },
  { name: 'beliefs', label: 'What we believe (only if officially supplied)', type: 'textarea' },
  { name: 'missionVision', label: 'Mission and vision', type: 'textarea', help: 'One point per line. Pre-filled with the official RCCG mission and vision. Leave the separate Vision and Mission boxes empty to use this.' },
  { name: 'privacyNotice', label: 'Privacy notice (approved wording)', type: 'textarea', help: 'Shown on the Privacy page under the plain description of what this site collects.' },
  { name: 'whatToExpect', label: 'What to expect on a first visit', type: 'textarea', help: 'Shown on the Plan a visit page. Leave empty to hide it.' },
  { name: 'logoUrl', label: 'Logo', type: 'image' }, { name: 'parentLogoUrl', label: 'Parent church (RCCG) logo', type: 'image' }, { name: 'heroImageUrl', label: 'Homepage banner', type: 'image' },
  { name: 'primaryColor', label: 'Main colour', type: 'color' }, { name: 'accentColor', label: 'Accent colour', type: 'color' },
  { name: 'address', label: 'Address' }, { name: 'phone', label: 'Phone' }, { name: 'email', label: 'Email', type: 'email' },
  { name: 'whatsapp', label: 'WhatsApp number (with country code)', help: 'For example 234803…' },
  { name: 'facebook', label: 'Facebook page', type: 'url' }, { name: 'threads', label: 'Threads', type: 'url' }, { name: 'youtube', label: 'YouTube channel', type: 'url' }, { name: 'instagram', label: 'Instagram', type: 'url' },
];

export function Settings() {
  const session = useSession();
  const church = useChurch();
  const doc = useDoc('publicSite', env.orgId);
  const [saved, setSaved] = useState(false);
  const save = useAction(async (v: Record<string, unknown>) => {
    await backend.set('publicSite', env.orgId, { ...v, organizationId: env.orgId, currency: churchDefaults.currency, timezone: churchDefaults.timezone });
    await audit(session.profile!, 'settings.update', env.orgId);
    setSaved(true);
  });
  if (doc.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="Church settings" description="Branding and public website text. Currency is NGN and timezone Africa/Lagos." />
      {saved && <Success>Saved.</Success>}
      <Card><Form fields={SETTINGS} initial={church} onSubmit={(v) => save.mutateAsync(v)} /></Card>
      <BackupCard />
    </>
  );
}

/** One-time creation of the organisation, public site and first branch by the owner. */
export function Setup() {
  const session = useSession();
  const me = session.profile!;
  const org = useDoc('organizations', env.orgId);
  const run = useAction(async (v: Record<string, any>) => {
    const organizationId = env.orgId;
    await backend.set('organizations', organizationId, { organizationId, name: v.name, currency: 'NGN', timezone: 'Africa/Lagos', createdBy: me.id, createdAt: backend.now() });
    await backend.set('branches', env.branchId, { organizationId, branchId: env.branchId, name: v.branch, address: v.address, phone: '', public: true, createdAt: backend.now() });
    await backend.set('publicSite', organizationId, { ...churchDefaults, organizationId, name: v.name, address: v.address });
    await backend.update('users', me.id, { displayName: me.displayName });
    await audit(me, 'organization.bootstrap', organizationId);
  });
  if (org.isLoading) return <Loading />;
  if (org.data) return <><PageHeader title="Setup" /><Success>Setup is complete. Next: church settings, departments and services.</Success></>;
  if (me.role !== 'owner') return <Empty>Only the owner can run first-time setup.</Empty>;
  return (
    <>
      <PageHeader title="First-time setup" description="Creates your church and its first branch. This runs once." />
      <Card className="max-w-xl">
        <Form submitLabel="Create church" onSubmit={(v) => run.mutateAsync(v)} fields={[
          { name: 'name', label: 'Church name', required: true, default: churchDefaults.name },
          { name: 'branch', label: 'First branch', required: true, default: 'Main Branch' },
          { name: 'address', label: 'Address' },
        ]} />
      </Card>
    </>
  );
}

export function Roles() {
  const perms = [...new Set(Object.values(permissions.roles).flat())].filter((p) => p !== '*').sort();
  const roles = Object.entries(permissions.roles as Record<string, string[]>).filter(([, p]) => p.length);
  return (
    <>
      <PageHeader title="Roles and permissions" description="What each role can do. Department heads get their powers from their department, not from this table. The owner can grant extra permissions to one person under Accounts." />
      <Table head={['Permission', ...roles.map(([r]) => roleLabel(r))]} rows={perms.map((p) => ({ key: p, cells: [p, ...roles.map(([, list]) => (list.includes('*') || list.includes(p) ? '✓' : ''))] }))} />
    </>
  );
}

const BACKUP_COLLECTIONS = ['members', 'visitors', 'followUps', 'branches', 'departments', 'departmentMemberships', 'services', 'serviceAssignments', 'events', 'eventRegistrations',
  'sermons', 'attendance', 'announcements', 'birthdayPublications', 'mediaAssets', 'prayerRequests', 'pastoralCare', 'financialAccounts', 'financialTransactions', 'budgets', 'auditLogs'];

/** Downloads everything this account is allowed to read as one JSON file. A manual copy for the free plan; see docs/BACKUP_AND_RECOVERY.md. */
async function readEverything() {
  const data: Record<string, Row[]> = {};
  const skipped: string[] = [];
  for (const col of BACKUP_COLLECTIONS) {
    try {
      const rows: Row[] = [];
      let cursor: unknown;
      do {
        const page = await backend.list(col, { where: orgWhere, limit: 200, after: cursor });
        rows.push(...page.rows);
        cursor = page.rows.length === 200 ? page.cursor : undefined;
      } while (cursor);
      data[col] = rows;
    } catch { skipped.push(col); }
  }
  return { data, skipped };
}

function BackupCard() {
  const session = useSession();
  const [state, setState] = useState<{ busy: boolean; note?: string }>({ busy: false });
  const [check, setCheck] = useState<{ rows?: BackupComparison[]; error?: string; busy?: boolean }>({});
  const run = async () => {
    setState({ busy: true });
    const { data, skipped } = await readEverything();
    const file = { exportedAt: new Date().toISOString(), exportedBy: session.profile!.email, organizationId: env.orgId, skippedBecauseNotAllowedOrFailed: skipped, data };
    download(`church-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(file, null, 2), 'application/json');
    await audit(session.profile!, 'backup.export', env.orgId);
    setState({ busy: false, note: `Downloaded ${Object.values(data).reduce((n, r) => n + r.length, 0)} records from ${Object.keys(data).length} lists.${skipped.length ? ` Not included (no access or unavailable): ${skipped.join(', ')}.` : ''}` });
  };
  const verify = async (f: File) => {
    setCheck({ busy: true });
    let parsed: unknown;
    try { parsed = JSON.parse(await f.text()); } catch { return setCheck({ error: 'This file could not be read. Is it a backup file from this app?' }); }
    const problem = validateBackup(parsed);
    if (problem) return setCheck({ error: problem });
    const { data } = await readEverything();
    setCheck({ rows: compareBackup(parsed as BackupFile, data) });
  };
  return (
    <Card className="mt-6">
      <h2 className="display text-xl">Backup copy</h2>
      <p className="mt-1 max-w-prose text-sm text-slate-600">Download a copy of the records your account can read. The free Firebase plan has no automatic backups, so do this monthly and before big changes. The file contains personal and financial data: keep it somewhere private. It does not include private messages or files.</p>
      <Button className="mt-3" disabled={state.busy} onClick={run}>{state.busy ? 'Preparing…' : 'Download backup'}</Button>
      {state.note && <Success>{state.note}</Success>}
      <h3 className="mt-6 font-semibold">Check a backup file</h3>
      <p className="max-w-prose text-sm text-slate-600">Compare a downloaded backup with what is in the app now. It shows what the file holds and what has been added or removed since. It does not change any data. This app cannot restore records automatically: posted finance entries can never be recreated from the app, so a restore means re-entering records by hand from the file, or asking a technical adviser.</p>
      <label className="mt-2 block text-sm">Backup file <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && verify(e.target.files[0])} /></label>
      {check.busy && <Loading />}
      {check.error && <p role="alert" className="mt-2 text-sm font-semibold text-red-800">{check.error}</p>}
      {check.rows && <Table head={['List', 'In the file', 'In the app now', 'In file, not in app', 'In app, not in file']} rows={check.rows.map((r) => ({ key: r.collection, cells: [r.collection, r.inFile, r.now, r.missingNow, r.newerThanFile] }))} />}
    </Card>
  );
}
