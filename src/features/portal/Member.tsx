import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { orgWhere, useAction, useDoc, useList } from '@/services/data';
import { Form, type Values } from '@/components/Form';
import { Badge, Button, Card, Empty, ErrorNote, Loading, PageHeader, Success, Table } from '@/components/ui';
import { formatDate, formatDateTime, toDate, today } from '@/utils/format';
import { attendanceId } from '../admin/Attendance';
import { TASK_STATUSES } from '../admin/configs';
import { useMyMemberships } from './Departments';

export function Profile() {
  const { profile, refresh } = useSession();
  const me = profile!;
  const member = useDoc('members', me.memberId);
  const history = useList('attendance', { where: [...orgWhere, ['personId', '==', me.memberId ?? '']], enabled: !!me.memberId });
  const departments = useMyMemberships();
  const deptNames = useList('departments', { where: orgWhere });
  const [sent, setSent] = useState('');
  const m = member.data;
  const prefs = useAction(async (v: Values) => {
    await backend.update('members', me.memberId, { contactPreference: v.contactPreference, publishBirthday: v.publishBirthday, publishPhoto: v.publishPhoto, updatedAt: backend.now() });
    if (!v.publishBirthday || !v.publishPhoto) await backend.remove('birthdayPublications', me.memberId).catch(() => undefined);
    setSent('Preferences saved.');
  });
  const correction = useAction(async (v: Values) => {
    await backend.set('correctionRequests', backend.newId('correctionRequests'), {
      organizationId: me.organizationId, branchId: m!.branchId, userId: me.id, memberId: me.memberId, memberName: m!.fullName, message: v.message, status: 'open', createdAt: backend.now(),
    });
    setSent('Your correction request has been sent.');
  });
  const account = useAction(async (v: Values) => { await backend.update('users', me.id, { displayName: v.displayName, phone: v.phone }); refresh(); setSent('Saved.'); });
  if (member.isLoading) return <Loading />;
  return (
    <>
      <PageHeader title="My profile" />
      {sent && <Success>{sent}</Success>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-2 font-bold">My account</h2>
          <Form initial={me} onSubmit={(v) => account.mutateAsync(v)} fields={[{ name: 'displayName', label: 'Display name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }]} /></Card>
        {!m ? <Empty>Your account is not linked to a member record yet. Ask an administrator.</Empty> : (<>
          <Card><h2 className="mb-2 font-bold">Membership</h2>
            <dl className="grid grid-cols-2 gap-1 text-sm">
              {([['Member number', m.memberNumber], ['Name', m.fullName], ['Date of birth', formatDate(m.dob)], ['Phone', m.phone], ['Address', m.address], ['Category', m.category?.replace(/_/g, ' ')], ['Joined', formatDate(m.dateJoined)],
                ['Departments', departments.rows.filter((d) => d.status === 'active').map((d) => deptNames.rows.find((x) => x.id === d.departmentId)?.name).join(', ')]] as const)
                .map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd>{v || '—'}</dd></div>)}
            </dl></Card>
          <Card><h2 className="mb-2 font-bold">Privacy and contact</h2>
            <Form initial={m} onSubmit={(v) => prefs.mutateAsync(v)} fields={[
              { name: 'contactPreference', label: 'Preferred contact', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
              { name: 'publishBirthday', label: 'The church may greet me publicly on my birthday', type: 'checkbox' },
              { name: 'publishPhoto', label: 'My photograph may appear with that greeting', type: 'checkbox' },
            ]} /></Card>
          <Card><h2 className="mb-2 font-bold">Request a correction</h2>
            <Form resetOnDone submitLabel="Send" onSubmit={(v) => correction.mutateAsync(v)} fields={[{ name: 'message', label: 'What should change?', type: 'textarea', required: true, max: 1000 }]} /></Card>
        </>)}
      </div>
      {history.rows.length > 0 && <><h2 className="mb-2 mt-6 font-bold">My attendance</h2>
        <Table head={['Date', 'Service']} rows={[...history.rows].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100).map((a) => ({ key: a.id, cells: [formatDate(a.date), a.serviceName] }))} /></>}
    </>
  );
}

export function CheckIn() {
  const { profile } = useSession();
  const me = profile!;
  const [params] = useSearchParams();
  const [serviceId, date, code, branchId, serviceName] = ['s', 'd', 'c', 'b', 'n'].map((k) => params.get(k) ?? '');
  const member = useDoc('members', me.memberId);
  const [done, setDone] = useState(false);
  const go = useAction(async () => {
    try {
      await backend.set('attendance', attendanceId(serviceId, date, me.memberId), {
        organizationId: me.organizationId, branchId, serviceId, serviceName, date, personType: 'member', personId: me.memberId,
        personName: member.data!.fullName, method: 'qr', status: 'present', code, recordedBy: me.id, createdAt: backend.now(),
      });
    } catch { throw new Error('Check-in was refused. The code may have expired, or you are already checked in.'); }
    setDone(true);
  });
  return (
    <>
      <PageHeader title="Self check-in" />
      {!code ? <Empty>Scan the QR code shown at the service to check in.</Empty> : !me.memberId ? <Empty>Your account is not linked to a member record yet.</Empty> : (
        <Card className="max-w-md">
          <p className="mb-3">{serviceName} · {formatDate(date)}</p>
          {done ? <Success>You are checked in. Welcome!</Success> : <Button busy={go.isPending} disabled={!member.data} onClick={() => go.mutate(undefined)}>Check me in</Button>}
          <ErrorNote error={go.error} />
        </Card>
      )}
    </>
  );
}

export function MyTasks() {
  const { profile } = useSession();
  const tasks = useList('tasks', { where: [...orgWhere, ['assigneeUid', '==', profile!.id]] });
  const meetings = useList('meetings', { where: [...orgWhere, ['participantUids', 'array-contains', profile!.id]] });
  const update = useAction(async ({ id, status }: { id: string; status: string }) => backend.update('tasks', id, { status, updatedAt: backend.now() }));
  const upcoming = meetings.rows.filter((m) => m.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <PageHeader title="My tasks and meetings" />
      <ErrorNote error={tasks.error ?? meetings.error ?? update.error} />
      {tasks.rows.length === 0 ? <Empty>No tasks assigned to you.</Empty> : (
        <Table head={['Task', 'Details', 'Due', 'Status']} rows={tasks.rows.map((t) => ({ key: t.id, cells: [t.title, t.description, formatDate(t.dueDate),
          <select className="input" aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => update.mutate({ id: t.id, status: e.target.value })}>{TASK_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}</select>] }))} />
      )}
      <h2 className="mb-2 mt-6 font-bold">Upcoming meetings</h2>
      {upcoming.length === 0 ? <Empty>No upcoming meetings.</Empty> : <Table head={['Meeting', 'Date', 'Time', 'Venue']} rows={upcoming.map((m) => ({ key: m.id, cells: [m.title, formatDate(m.date), m.startTime, m.venue] }))} />}
    </>
  );
}

export function Notifications() {
  const { profile } = useSession();
  const q = useList('notifications', { where: [['userId', '==', profile!.id]] });
  const read = useAction(async (id: string) => backend.update('notifications', id, { read: true }));
  const rows = [...q.rows].sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0));
  return (
    <>
      <PageHeader title="Notifications" />
      <ErrorNote error={q.error} />
      {rows.length === 0 ? <Empty>Nothing new.</Empty> : rows.map((n) => (
        <Card key={n.id} className="mb-2">
          <p className={n.read ? '' : 'font-semibold'}>{n.title} {!n.read && <Badge>new</Badge>}</p><p className="text-sm">{n.body}</p>
          <p className="text-xs text-slate-500">{formatDateTime(n.createdAt)}</p>
          <div className="flex gap-2">
            {n.link?.startsWith('/') && <Link className="btn btn-secondary" to={n.link} onClick={() => read.mutate(n.id)}>Open</Link>}
            {!n.read && <Button variant="ghost" onClick={() => read.mutate(n.id)}>Mark as read</Button>}
          </div>
        </Card>
      ))}
    </>
  );
}
