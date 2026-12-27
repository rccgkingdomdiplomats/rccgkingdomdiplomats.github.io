import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, notify, orgWhere, useAction, useDoc, useList } from '@/services/data';
import { Form, type Values } from '@/components/Form';
import { Badge, Button, Card, Empty, ErrorNote, Loading, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import { formatDate, formatDateTime, toDate, today } from '@/utils/format';
import type { Row, Where } from '@/services/types';
import { meetingFields, NotesButton, taskFields, TASK_STATUSES } from '../admin/configs';

export function useMyMemberships() {
  const { profile } = useSession();
  return useList('departmentMemberships', { where: [...orgWhere, ['memberId', '==', profile?.memberId ?? '']], enabled: !!profile?.memberId });
}

export function DepartmentList() {
  const session = useSession();
  const mine = useMyMemberships();
  const all = useList('departments', { where: session.can('departments.manage') ? session.scope : orgWhere });
  const ids = new Set(mine.rows.filter((m) => m.status === 'active').map((m) => m.departmentId));
  const list = all.rows.filter((d) => ids.has(d.id) || session.can('departments.manage'));
  return (
    <>
      <PageHeader title="My departments" />
      <ErrorNote error={all.error ?? mine.error} />
      {all.isLoading ? <Loading /> : list.length === 0 ? <Empty>You have not been added to a department yet.</Empty> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{list.map((d) => (
          <Card key={d.id}><h2 className="font-semibold"><Link to={d.id}>{d.name}</Link></h2><p className="text-sm text-slate-600">{d.description}</p></Card>))}
        </div>
      )}
    </>
  );
}

interface Ctx { dept: Row; lead: boolean; manage: boolean; where: Where[]; members: Row[] }

export function DepartmentPortal() {
  const { id = '' } = useParams();
  const session = useSession();
  const dept = useDoc('departments', id);
  const mine = useMyMemberships();
  const [tab, setTab] = useState('overview');
  const membership = mine.rows.find((m) => m.departmentId === id && m.status === 'active');
  const manage = session.can('departments.manage') && !!dept.data && (session.orgWide || (session.profile!.branchIds ?? []).includes(dept.data.branchId));
  const lead = manage || ['head', 'assistant'].includes(membership?.role);
  const where: Where[] = [...orgWhere, ['branchId', '==', dept.data?.branchId ?? ''], ['departmentId', '==', id]];
  const members = useList('departmentMemberships', { where, enabled: !!dept.data && (manage || !!membership) });
  if (dept.isLoading || mine.isLoading) return <Loading />;
  if (!dept.data || (!manage && !membership)) return <Empty>You do not have access to this department.</Empty>;
  const ctx: Ctx = { dept: dept.data, lead, manage, where, members: members.rows.filter((m) => m.status === 'active') };
  return (
    <>
      <PageHeader title={dept.data.name} description={dept.data.description} />
      <Tabs value={tab} onChange={setTab} tabs={[['overview', 'Overview'], ['members', 'Members'], ['news', 'Announcements'], ['talk', 'Discussions'], ['tasks', 'Tasks'], ['roster', 'Duty roster'], ['meetings', 'Meetings'], ['resources', 'Documents']]} />
      <ErrorNote error={members.error} />
      {tab === 'overview' && <Overview {...ctx} />}
      {tab === 'members' && <Members {...ctx} />}
      {tab === 'news' && <News {...ctx} />}
      {tab === 'talk' && <Discussions {...ctx} />}
      {tab === 'tasks' && <Tasks {...ctx} />}
      {tab === 'roster' && <Rosters {...ctx} />}
      {tab === 'meetings' && <Meetings {...ctx} />}
      {tab === 'resources' && <Resources {...ctx} />}
    </>
  );
}

const base = (dept: Row) => ({ organizationId: dept.organizationId, branchId: dept.branchId, departmentId: dept.id });

function Overview({ dept, members, where }: Ctx) {
  const tasks = useList('tasks', { where });
  const heads = members.filter((m) => m.role !== 'member');
  const open = tasks.rows.filter((t) => !['completed', 'cancelled'].includes(t.status)).length;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Card><p className="text-3xl font-bold">{members.length}</p><p className="text-sm">Active members</p></Card>
      <Card><p className="text-3xl font-bold">{open}</p><p className="text-sm">Open tasks ({tasks.rows.length} in total)</p></Card>
      <Card><p className="font-semibold">Leaders</p>{heads.length ? heads.map((h) => <p key={h.id} className="text-sm">{h.memberName} ({h.role})</p>) : <p className="text-sm">Not assigned</p>}<p className="mt-2 text-sm">{dept.meetingSchedule}</p></Card>
    </div>
  );
}

function Members({ dept, manage, members }: Ctx) {
  const session = useSession();
  const [adding, setAdding] = useState(false);
  const people = useList('members', { where: [...orgWhere, ['branchId', '==', dept.branchId]], enabled: manage && session.can('members.view') });
  const put = useAction(async ({ memberId, role, status }: { memberId: string; role: string; status: string }) => {
    const person = people.rows.find((p) => p.id === memberId);
    const old = members.find((m) => m.memberId === memberId);
    await backend.set('departmentMemberships', `${dept.id}_${memberId}`, {
      ...base(dept), memberId, role, status, memberName: person?.fullName ?? old?.memberName ?? '', userId: person?.userId ?? old?.userId ?? '',
      joinedAt: old?.joinedAt ?? today(), leftAt: status === 'active' ? '' : today(),
    });
    await audit(session.profile!, 'departmentMemberships.update', `${dept.id}_${memberId}`, `${role}, ${status}`);
    setAdding(false);
  });
  return (
    <>
      {manage && <Button className="mb-3" onClick={() => setAdding(true)}>Add or change a member</Button>}
      <ErrorNote error={put.error} />
      {members.length === 0 ? <Empty>No members yet.</Empty> : (
        <Table head={['Name', 'Role', 'Since', '']} rows={members.map((m) => ({ key: m.id, cells: [m.memberName, <Badge>{m.role}</Badge>, formatDate(m.joinedAt),
          manage ? <Button variant="ghost" onClick={() => confirm(`Remove ${m.memberName}?`) && put.mutate({ memberId: m.memberId, role: 'member', status: 'removed' })}>Remove</Button> : null] }))} />
      )}
      {adding && (
        <Modal title="Department member" onClose={() => setAdding(false)}>
          <Form key={people.rows.length} onSubmit={(v) => put.mutateAsync({ memberId: v.memberId, role: v.role, status: 'active' })} fields={[
            { name: 'memberId', label: 'Member', type: 'select', required: true, options: people.rows.map((p) => [p.id, p.fullName] as [string, string]) },
            { name: 'role', label: 'Position', type: 'select', required: true, default: 'member', options: ['member', 'head', 'assistant'] },
          ]} />
        </Modal>
      )}
    </>
  );
}

function News({ dept, lead, where }: Ctx) {
  const q = useList('announcements', { where: [...where, ['audience', '==', 'department'], ['published', '==', true]] });
  const post = useAction(async (v: Values) => backend.set('announcements', backend.newId('announcements'), {
    ...base(dept), ...v, audience: 'department', kind: 'general', published: true, publishDate: today(), expiryDate: '', createdAt: backend.now(),
  }));
  const remove = useAction(async (id: string) => backend.remove('announcements', id));
  return (
    <>
      {lead && <Card className="mb-4"><Form resetOnDone submitLabel="Post announcement" onSubmit={(v) => post.mutateAsync(v)} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'body', label: 'Message', type: 'textarea', required: true }]} /></Card>}
      <ErrorNote error={q.error ?? remove.error} />
      {q.rows.length === 0 ? <Empty>No department announcements.</Empty> : q.rows.map((a) => (
        <Card key={a.id} className="mb-3"><h3 className="font-semibold">{a.title}</h3><p className="whitespace-pre-line text-sm">{a.body}</p>
          <p className="text-xs text-slate-600">{formatDate(a.publishDate)}</p>{lead && <Button variant="ghost" onClick={() => remove.mutate(a.id)}>Delete</Button>}</Card>))}
    </>
  );
}

const byTime = (a: Row, b: Row) => (toDate(a.createdAt)?.getTime() ?? 0) - (toDate(b.createdAt)?.getTime() ?? 0);

function Discussions({ dept, lead, where }: Ctx) {
  const { profile } = useSession();
  const threads = useList('threads', { where });
  const posts = useList('posts', { where });
  const author = { ...base(dept), authorUid: profile!.id, authorName: profile!.displayName };
  const add = useAction(async ({ col, data }: { col: string; data: Values }) => backend.set(col, backend.newId(col), { ...author, ...data, createdAt: backend.now() }));
  const remove = useAction(async ({ col, id }: { col: string; id: string }) => backend.remove(col, id));
  const canRemove = (r: Row) => lead || r.authorUid === profile!.id;
  return (
    <>
      <Card className="mb-4"><Form resetOnDone submitLabel="Start discussion" onSubmit={(data) => add.mutateAsync({ col: 'threads', data })} fields={[{ name: 'title', label: 'Topic', required: true, max: 150 }, { name: 'body', label: 'Message', type: 'textarea', required: true }]} /></Card>
      <ErrorNote error={threads.error ?? add.error ?? remove.error} />
      {[...threads.rows].sort(byTime).reverse().map((t) => (
        <Card key={t.id} className="mb-3">
          <h3 className="font-semibold">{t.title}</h3><p className="whitespace-pre-line text-sm">{t.body}</p>
          <p className="text-xs text-slate-600">{t.authorName} · {formatDateTime(t.createdAt)}</p>
          {canRemove(t) && <Button variant="ghost" onClick={() => confirm('Delete this discussion?') && remove.mutate({ col: 'threads', id: t.id })}>Delete</Button>}
          <div className="ml-3 mt-2 border-l-2 border-slate-100 pl-3">
            {posts.rows.filter((p) => p.threadId === t.id).sort(byTime).map((p) => (
              <div key={p.id} className="mb-2 text-sm"><b>{p.authorName}</b> <span className="text-xs text-slate-600">{formatDateTime(p.createdAt)}</span><p>{p.body}</p>
                {canRemove(p) && <button type="button" className="text-xs text-red-700" onClick={() => remove.mutate({ col: 'posts', id: p.id })}>Remove</button>}</div>))}
            <form className="flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem('reply') as HTMLInputElement;
              if (input.value.trim()) add.mutate({ col: 'posts', data: { threadId: t.id, body: input.value.trim() } });
              input.value = '';
            }}>
              <input name="reply" className="input" aria-label={`Reply to ${t.title}`} placeholder="Reply…" maxLength={3000} />
              <Button type="submit" variant="secondary">Reply</Button>
            </form>
          </div>
        </Card>
      ))}
    </>
  );
}

function Tasks({ dept, lead, where, members }: Ctx) {
  const { profile } = useSession();
  const me = profile!;
  const q = useList('tasks', { where });
  const [adding, setAdding] = useState(false);
  const people = members.filter((m) => m.userId).map((m) => [m.userId, m.memberName] as [string, string]);
  const create = useAction(async (v: Values) => {
    await backend.set('tasks', backend.newId('tasks'), { ...base(dept), ...v, createdBy: me.id, createdAt: backend.now() });
    if (v.assigneeUid) await notify(me, v.assigneeUid, 'New department task', v.title, '/portal/tasks', dept.id);
    setAdding(false);
  });
  const status = useAction(async ({ id, value }: { id: string; value: string }) => backend.update('tasks', id, { status: value, updatedAt: backend.now() }));
  return (
    <>
      {lead && <Button className="mb-3" onClick={() => setAdding(true)}>New task</Button>}
      <ErrorNote error={q.error ?? status.error} />
      {q.rows.length === 0 ? <Empty>No tasks.</Empty> : (
        <Table head={['Task', 'Assigned to', 'Due', 'Status']} rows={q.rows.map((t) => ({ key: t.id, cells: [t.title, people.find(([u]) => u === t.assigneeUid)?.[1] ?? '—', formatDate(t.dueDate),
          lead || t.assigneeUid === me.id
            ? <select className="input" aria-label={`Status of ${t.title}`} value={t.status} onChange={(e) => status.mutate({ id: t.id, value: e.target.value })}>{TASK_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}</select>
            : <Badge>{t.status}</Badge>] }))} />
      )}
      {adding && <Modal title="New task" onClose={() => setAdding(false)}><Form fields={taskFields(people)} onSubmit={(v) => create.mutateAsync(v)} /></Modal>}
    </>
  );
}

function Rosters({ dept, lead, where, members }: Ctx) {
  const { profile } = useSession();
  const me = profile!;
  const q = useList('rosters', { where: lead ? where : [...where, ['published', '==', true]] });
  const responses = useList('rosterResponses', { where: lead ? where : [...where, ['userId', '==', me.id]] });
  const [adding, setAdding] = useState(false);
  const [entries, setEntries] = useState<{ memberId: string; userId: string; name: string; duty: string }[]>([]);
  const create = useAction(async (v: Values) => {
    if (!entries.length) throw new Error('Add at least one person.');
    await backend.set('rosters', backend.newId('rosters'), { ...base(dept), date: v.date, serviceName: v.serviceName, entries, published: false, createdAt: backend.now() });
    setEntries([]); setAdding(false);
  });
  const publish = useAction(async (r: Row) => {
    await backend.update('rosters', r.id, { published: !r.published });
    if (!r.published) await Promise.all(r.entries.map((e: any) => notify(me, e.userId, 'Duty roster', `${e.duty} on ${formatDate(r.date)}`, `/portal/departments/${dept.id}`, dept.id)));
  });
  const respond = useAction(async ({ r, status }: { r: Row; status: string }) => backend.set('rosterResponses', `${r.id}_${me.id}`, {
    ...base(dept), rosterId: r.id, userId: me.id, status, at: backend.now(),
  }));
  return (
    <>
      {lead && <Button className="mb-3" onClick={() => setAdding(true)}>New roster</Button>}
      <ErrorNote error={q.error ?? publish.error ?? respond.error} />
      {(() => {
        const mine = q.rows.filter((r) => r.published && r.date >= today() && r.entries.some((e: any) => e.userId === me.id));
        return mine.length ? <Card className="mb-4 border-(--primary)"><h3 className="display text-xl">My coming duties</h3>
          <ul className="mt-1 text-sm">{mine.map((r) => <li key={r.id}>{formatDate(r.date)}: {r.entries.filter((e: any) => e.userId === me.id).map((e: any) => e.duty).join(', ')} ({r.serviceName})</li>)}</ul></Card> : null;
      })()}
      {q.rows.length === 0 ? <Empty>No rosters.</Empty> : [...q.rows].sort((a, b) => b.date.localeCompare(a.date)).map((r) => (
        <Card key={r.id} className="mb-3">
          <h3 className="font-semibold">{formatDate(r.date)} · {r.serviceName} {lead && <Badge>{r.published ? 'published' : 'draft'}</Badge>}</h3>
          <ul className="my-2 text-sm">{r.entries.map((e: any, i: number) => {
            const answer = responses.rows.find((x) => x.rosterId === r.id && x.userId === e.userId)?.status;
            return <li key={i} className="flex flex-wrap items-center gap-2 py-1"><b>{e.duty}</b> {e.name} {answer && <Badge>{answer}</Badge>}
              {e.userId === me.id && r.published && <>
                <Button variant="secondary" onClick={() => respond.mutate({ r, status: 'confirmed' })}>Confirm</Button>
                <Button variant="ghost" onClick={() => respond.mutate({ r, status: 'declined' })}>Decline</Button>
                <Button variant="ghost" onClick={() => respond.mutate({ r, status: 'substitute_requested' })}>Ask for substitute</Button>
              </>}</li>;
          })}</ul>
          {lead && r.published && (() => {
            const answers = responses.rows.filter((x) => x.rosterId === r.id);
            const count = (s: string) => answers.filter((x) => x.status === s).length;
            const waiting = r.entries.length - answers.length;
            const issues = count('declined') + count('substitute_requested');
            return <p className={`mb-2 text-sm ${issues ? 'font-semibold text-red-800' : 'text-slate-700'}`} role="status">
              {count('confirmed')} confirmed, {count('declined')} declined, {count('substitute_requested')} asked for a substitute, {Math.max(0, waiting)} not yet answered.{issues ? ' Needs your attention.' : ''}</p>;
          })()}
          {lead && <Button variant="secondary" onClick={() => publish.mutate(r)}>{r.published ? 'Unpublish' : 'Publish'}</Button>}
        </Card>
      ))}
      {adding && (
        <Modal title="New roster" onClose={() => setAdding(false)}>
          <div className="mb-4 rounded-lg bg-slate-50 p-3">
            <Form resetOnDone submitLabel="Add person" fields={[
              { name: 'memberId', label: 'Person', type: 'select', required: true, options: members.map((m) => [m.memberId, m.memberName] as [string, string]) },
              { name: 'duty', label: 'Duty', required: true },
            ]} onSubmit={async (v) => {
              const m = members.find((x) => x.memberId === v.memberId)!;
              setEntries((list) => [...list, { memberId: m.memberId, userId: m.userId ?? '', name: m.memberName, duty: v.duty }]);
            }} />
            <ul className="mt-2 text-sm">{entries.map((e, i) => <li key={i}>{e.duty}: {e.name}</li>)}</ul>
          </div>
          <Form submitLabel="Save roster" onSubmit={(v) => create.mutateAsync(v)} fields={[{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'serviceName', label: 'Service', required: true }]} />
        </Modal>
      )}
    </>
  );
}

function Meetings({ dept, lead, where, members }: Ctx) {
  const q = useList('meetings', { where });
  const [adding, setAdding] = useState(false);
  const people = members.filter((m) => m.userId).map((m) => [m.userId, m.memberName] as [string, string]);
  const create = useAction(async (v: Values) => {
    await backend.set('meetings', backend.newId('meetings'), { ...base(dept), ...v, createdAt: backend.now() });
    setAdding(false);
  });
  return (
    <>
      {lead && <Button className="mb-3" onClick={() => setAdding(true)}>New meeting</Button>}
      <ErrorNote error={q.error} />
      {q.rows.length === 0 ? <Empty>No meetings.</Empty> : (
        <Table head={['Meeting', 'Date', 'Time', 'Venue', 'Agenda', '']} rows={[...q.rows].sort((a, b) => b.date.localeCompare(a.date)).map((m) => ({ key: m.id, cells: [m.title, formatDate(m.date), m.startTime, m.venue, m.agenda, lead ? <NotesButton meeting={m} /> : null] }))} />
      )}
      {adding && <Modal title="New meeting" onClose={() => setAdding(false)}><Form fields={meetingFields(people)} initial={{ meetingType: 'department' }} onSubmit={(v) => create.mutateAsync(v)} /></Modal>}
    </>
  );
}

function Resources({ dept, lead, where }: Ctx) {
  const q = useList('departmentResources', { where });
  const add = useAction(async (v: Values) => backend.set('departmentResources', backend.newId('departmentResources'), { ...base(dept), ...v, createdAt: backend.now() }));
  const remove = useAction(async (id: string) => backend.remove('departmentResources', id));
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">Links only. Keep the files in a service with its own sharing controls (for example Google Drive) and restrict who can open them there.</p>
      {lead && <Card className="mb-4"><Form resetOnDone submitLabel="Add link" onSubmit={(v) => add.mutateAsync(v)} fields={[{ name: 'title', label: 'Title', required: true }, { name: 'url', label: 'Link', type: 'url', required: true }]} /></Card>}
      <ErrorNote error={q.error ?? remove.error} />
      {q.rows.length === 0 ? <Empty>No documents.</Empty> : <ul>{q.rows.map((r) => (
        <li key={r.id} className="py-1"><a className="text-(--primary)" href={r.url} target="_blank" rel="noreferrer">{r.title}</a>{lead && <Button variant="ghost" onClick={() => remove.mutate(r.id)}>Remove</Button>}</li>))}</ul>}
    </>
  );
}
