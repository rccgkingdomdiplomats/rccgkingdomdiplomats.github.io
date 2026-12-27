import { useState } from 'react';
import QRCode from 'qrcode';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, useAction, useList } from '@/services/data';
import { addDays, formatDate, today } from '@/utils/format';
import { download, parseCsv, toCsv } from '@/utils/csv';
import { Button, Card, Empty, ErrorNote, Loading, PageHeader, Success, Table, Tabs } from '@/components/ui';
import type { Row, Where } from '@/services/types';

export function Attendance() {
  const session = useSession();
  const [tab, setTab] = useState(session.can('attendance.record') ? 'record' : 'report');
  const tabs: [string, string][] = [
    ...(session.can('attendance.record') ? [['record', 'Check-in desk'] as [string, string]] : []),
    ['report', 'Reports'], ['absence', 'Absence review'],
  ];
  if (!session.branch) return <><PageHeader title="Attendance" /><Empty>Choose a specific branch at the top of the page to work with attendance.</Empty></>;
  return (
    <>
      <PageHeader title="Attendance" />
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'record' ? <Record /> : tab === 'report' ? <Report /> : <Absence />}
    </>
  );
}

export const attendanceId = (serviceId: string, date: string, personId: string) => `${serviceId}_${date}_${personId}`;

function Record() {
  const session = useSession();
  const me = session.profile!;
  const [date, setDate] = useState(today());
  const [serviceId, setServiceId] = useState('');
  const [who, setWho] = useState<'member' | 'visitor'>('member');
  const [search, setSearch] = useState('');
  const [qr, setQr] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState<unknown>(null);
  const services = useList('services', { where: session.scope });
  const events = useList('events', { where: session.scope });
  const sessions = [
    ...services.rows.filter((s) => s.status !== 'archived').map((s) => [s.id, s.name] as [string, string]),
    ...events.rows.filter((e) => e.date <= date && (e.endDate || e.date) >= date).map((e) => [e.id, e.title] as [string, string]),
  ];
  const serviceName = sessions.find(([id]) => id === serviceId)?.[1] ?? '';
  const members = useList('members', { where: session.scope, orderBy: ['fullName', 'asc'], limit: 1000, enabled: session.can('members.view') });
  const visitors = useList('visitors', { where: session.scope, orderBy: ['createdAt', 'desc'], limit: 300, enabled: session.can('visitors.view') });
  const marked = useList('attendance', { where: [...session.scope, ['serviceId', '==', serviceId], ['date', '==', date]], enabled: !!serviceId && session.can('attendance.view') });
  const present = new Set(marked.rows.map((r) => r.personId));
  const people = (who === 'member' ? members.rows.filter((m) => m.status !== 'archived') : visitors.rows)
    .filter((p) => !search || `${p.fullName} ${p.memberNumber ?? ''} ${p.phone ?? ''}`.toLowerCase().includes(search.toLowerCase()));

  const record = (personType: string, p: Row, method: string) => backend.set('attendance', attendanceId(serviceId, date, p.id), {
    organizationId: me.organizationId, branchId: session.branch, serviceId, serviceName, date, personType, personId: p.id,
    personName: p.fullName, method, status: 'present', recordedBy: me.id, createdAt: backend.now(),
  });
  const mark = useAction(async (p: Row) => record(who, p, 'staff'));
  const unmark = useAction(async (p: Row) => {
    await backend.remove('attendance', attendanceId(serviceId, date, p.id));
    await audit(me, 'attendance.remove', attendanceId(serviceId, date, p.id));
  });
  const importCsv = useAction(async (file: File) => {
    const [head, ...lines] = parseCsv(await file.text());
    const column = head.findIndex((h) => h.trim().toLowerCase() === 'membernumber');
    if (column < 0) throw new Error('The CSV needs a column headed memberNumber.');
    let added = 0, skipped = 0;
    for (const line of lines) {
      const m = members.rows.find((x) => x.memberNumber === line[column]?.trim());
      if (!m || present.has(m.id)) { skipped++; continue; }
      await record('member', m, 'csv'); present.add(m.id); added++;
    }
    await audit(me, 'attendance.import', serviceId, `${added} added, ${skipped} skipped`);
    setMessage(`Imported ${added}. Skipped ${skipped} (unknown number or already recorded).`);
  });

  async function openQr() {
    setFailure(null);
    try {
      const id = `${serviceId}_${date}`;
      const old = await backend.get('checkinCodes', id).catch(() => null);
      const code = old?.code ?? crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      await backend.set('checkinCodes', id, {
        organizationId: me.organizationId, branchId: session.branch, serviceId, date, code,
        expiresAt: backend.timestamp(new Date(Date.now() + 4 * 3600_000)),
      });
      const params = new URLSearchParams({ s: serviceId, d: date, c: code, b: session.branch, n: serviceName });
      setQr(await QRCode.toDataURL(`${location.origin}${location.pathname}#/portal/checkin?${params}`, { width: 320 }));
    } catch (e) { setFailure(e); }
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-3">
        <label className="text-sm">Date<input className="input" type="date" value={date} onChange={(e) => { setDate(e.target.value); setQr(''); }} /></label>
        <label className="text-sm">Service or event
          <select className="input" value={serviceId} onChange={(e) => { setServiceId(e.target.value); setQr(''); }}>
            <option value="">Choose…</option>{sessions.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        </label>
      </div>
      {!serviceId ? <Empty>Choose a service to start checking people in.</Empty> : (
        <>
          <Card className="sticky top-2 z-10 mb-4">
            <p className="display mb-2 text-3xl" role="status" aria-live="polite">{present.size} present</p>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={openQr}>Show QR self check-in</Button>
              <label className="text-sm">Import CSV <input type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && importCsv.mutate(e.target.files[0])} /></label>
            </div>
            {qr && <figure className="mt-3"><img src={qr} alt="QR code for member self check-in" /><figcaption className="text-sm text-slate-600">Members signed in on their phones scan this. It expires in 4 hours.</figcaption></figure>}
            {message && <Success>{message}</Success>}
          </Card>
          <ErrorNote error={failure ?? mark.error ?? unmark.error ?? importCsv.error ?? marked.error ?? members.error} />
          <div className="mb-3 flex flex-wrap gap-2">
            <Button variant={who === 'member' ? 'primary' : 'secondary'} onClick={() => setWho('member')}>Members</Button>
            <Button variant={who === 'visitor' ? 'primary' : 'secondary'} onClick={() => setWho('visitor')}>Visitors</Button>
            <input className="input max-w-xs" type="search" aria-label="Find a person" placeholder="Name, number or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {members.isLoading ? <Loading /> : people.length === 0 ? <Empty>Nobody found.</Empty> : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {people.slice(0, 200).map((p) => (
                <li key={p.id} className="flex min-h-16 items-center justify-between gap-3 p-3 sm:p-4">
                  <span className="text-lg">{p.fullName} <span className="block text-sm text-slate-600 sm:inline">{p.memberNumber ?? p.phone}</span></span>
                  {present.has(p.id)
                    ? <span className="flex items-center gap-2 text-base font-semibold text-emerald-800">Present
                        {session.can('attendance.edit') && <Button variant="ghost" onClick={() => unmark.mutate(p)}>Undo</Button>}</span>
                    : <Button className="min-h-12 min-w-28 text-base" onClick={() => mark.mutate(p)}>Check in</Button>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function useRecent(scope: Where[]) {
  return useList('attendance', { where: scope, orderBy: ['date', 'desc'], limit: 2000 });
}

export function summarise(rows: Row[]) {
  const sessions = new Map<string, { date: string; service: string; total: number; members: number; visitors: number }>();
  const months = new Map<string, number>();
  for (const r of rows) {
    const key = `${r.date}_${r.serviceId}`;
    const s = sessions.get(key) ?? { date: r.date, service: r.serviceName, total: 0, members: 0, visitors: 0 };
    s.total++; if (r.personType === 'member') s.members++; else s.visitors++;
    sessions.set(key, s);
    months.set(r.date.slice(0, 7), (months.get(r.date.slice(0, 7)) ?? 0) + 1);
  }
  return { sessions: [...sessions.values()].sort((a, b) => b.date.localeCompare(a.date)), months: [...months].sort().reverse() };
}

function Report() {
  const session = useSession();
  const q = useRecent(session.scope);
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const [person, setPerson] = useState('');
  const rows = q.rows.filter((r) => r.date >= from && r.date <= to && (!person || r.personName?.toLowerCase().includes(person.toLowerCase())));
  const { sessions, months } = summarise(rows);
  const visitorIds = new Map<string, number>();
  rows.filter((r) => r.personType === 'visitor').forEach((r) => visitorIds.set(r.personId, (visitorIds.get(r.personId) ?? 0) + 1));
  if (q.isLoading) return <Loading />;
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-3">
        <label className="text-sm">From<input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-sm">To<input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="text-sm">Individual history<input className="input" placeholder="Name" value={person} onChange={(e) => setPerson(e.target.value)} /></label>
        {session.can('attendance.report') && <Button variant="secondary" className="self-end" onClick={() => download('attendance.csv', toCsv(rows, ['date', 'serviceName', 'personName', 'personType', 'method']))}>Export CSV</Button>}
      </div>
      <ErrorNote error={q.error} />
      {q.rows.length === 2000 && <p className="text-sm text-amber-800">Showing the latest 2,000 records only.</p>}
      <p className="mb-3 text-sm">Visitors: {visitorIds.size}, of whom {[...visitorIds.values()].filter((n) => n > 1).length} returned.</p>
      {sessions.length === 0 ? <Empty>No attendance in this period.</Empty> : person ? (
        <Table head={['Date', 'Service', 'Name', 'Method']} rows={rows.map((r) => ({ key: r.id, cells: [formatDate(r.date), r.serviceName, r.personName, r.method] }))} />
      ) : (
        <>
          <Table head={['Month', 'Check-ins']} rows={months.map(([m, n]) => ({ key: m, cells: [m, <span className="flex items-center gap-2"><span className="h-2 rounded bg-(--primary)" style={{ width: `${(n / Math.max(...months.map((x) => x[1]))) * 10}rem` }} />{n}</span>] }))} />
          <div className="h-4" />
          <Table head={['Date', 'Service', 'Members', 'Visitors', 'Total']} rows={sessions.map((s) => ({ key: `${s.date}${s.service}`, cells: [formatDate(s.date), s.service, s.members, s.visitors, s.total] }))} />
        </>
      )}
    </>
  );
}

/** Members absent from each of the last N recorded services of one service type. */
export function absentees(members: Row[], rows: Row[], serviceId: string, threshold: number) {
  const mine = rows.filter((r) => r.serviceId === serviceId);
  const dates = [...new Set(mine.map((r) => r.date))].sort().reverse().slice(0, threshold);
  if (dates.length < threshold) return null;
  const seen = new Set(mine.filter((r) => dates.includes(r.date)).map((r) => r.personId));
  return members.filter((m) => m.status === 'active' && !seen.has(m.id) && (!m.dateJoined || m.dateJoined <= dates[dates.length - 1]));
}

function Absence() {
  const session = useSession();
  const me = session.profile!;
  const q = useRecent(session.scope);
  const [threshold, setThreshold] = useState(3);
  const [serviceId, setServiceId] = useState('');
  const [created, setCreated] = useState<string[]>([]);
  const services = [...new Map(q.rows.map((r) => [r.serviceId, r.serviceName]))];
  const members = useList('members', { where: session.scope, orderBy: ['fullName', 'asc'], limit: 1000 });
  const list = serviceId ? absentees(members.rows, q.rows, serviceId, threshold) : [];
  const task = useAction(async (m: Row) => {
    await backend.set('tasks', `absence_${m.id}_${today()}`, {
      organizationId: me.organizationId, branchId: session.branch, departmentId: '', assigneeUid: me.id, priority: 'normal',
      title: `Follow up: ${m.fullName}`, description: `Missed the last ${threshold} recorded services. Check in kindly; respect contact preference: ${m.contactPreference || 'not stated'}.`,
      dueDate: addDays(today(), 7), status: 'not_started', createdBy: me.id, createdAt: backend.now(),
    });
    setCreated((c) => [...c, m.id]);
  });
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">A missed service does not mean someone has disengaged. This is a list to review with care.</p>
      <div className="mb-3 flex flex-wrap gap-3">
        <label className="text-sm">Service<select className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}><option value="">Choose…</option>{services.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <label className="text-sm">Missed in a row<input className="input w-24" type="number" min={2} max={12} value={threshold} onChange={(e) => setThreshold(Math.max(2, Number(e.target.value)))} /></label>
      </div>
      <ErrorNote error={task.error ?? q.error} />
      {!serviceId ? <Empty>Choose a service.</Empty> : list === null ? <Empty>Not enough recorded services yet.</Empty> : list.length === 0 ? <Empty>Nobody to review.</Empty> : (
        <Table head={['Name', 'Phone', 'Preference', '']} rows={list.map((m) => ({ key: m.id, cells: [m.fullName, m.phone || '—', m.contactPreference || '—',
          session.can('tasks.manage') ? <Button variant="secondary" disabled={created.includes(m.id)} onClick={() => task.mutate(m)}>{created.includes(m.id) ? 'Task created' : 'Create follow-up task'}</Button> : null] }))} />
      )}
    </>
  );
}
