import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { orgWhere, useDoc, useList } from '@/services/data';
import { env } from '@/config/env';
import { roleLabel } from '@/config/permissions';
import { Card, Empty, PageHeader, Table } from '@/components/ui';
import { formatDate, today } from '@/utils/format';
import { formatMoney } from '@/utils/money';
import { incomeAndExpense, type LedgerAccount, type LedgerEntry } from '@/utils/accounting';
import type { Where } from '@/services/types';
import { summarise } from '../admin/Attendance';

function Stat({ label, col, where, to }: { label: string; col: string; where: Where[]; to: string }) {
  const q = useQuery({ queryKey: [col, 'count', where], queryFn: () => backend.count(col, where) });
  return <Link to={to}><Card className="h-full"><p className="text-3xl font-bold">{q.isError ? '!' : q.data ?? '…'}</p><p className="text-sm text-slate-600">{label}</p></Card></Link>;
}

export function Dashboard() {
  const session = useSession();
  const me = session.profile!;
  const org = useDoc('organizations', env.orgId);
  const events = useList('events', { where: [...orgWhere, ['published', '==', true]] });
  const news = useList('announcements', { where: [...orgWhere, ['published', '==', true], ['audience', '==', 'members']] });
  const branchNews = useList('announcements', { where: [...orgWhere, ['published', '==', true], ['audience', '==', 'branch'], ['branchId', '==', me.branchId]] });
  const tasks = useList('tasks', { where: [...orgWhere, ['assigneeUid', '==', me.id]] });
  const upcoming = events.rows.filter((e) => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  const announcements = [...news.rows, ...branchNews.rows].filter((a) => !a.expiryDate || a.expiryDate >= today()).sort((a, b) => (b.publishDate ?? '').localeCompare(a.publishDate ?? '')).slice(0, 5);
  const open = tasks.rows.filter((t) => !['completed', 'cancelled'].includes(t.status)).length;
  return (
    <>
      <PageHeader title={`Welcome, ${me.displayName}`} description={`${roleLabel(me.role)} · ${session.branch ? 'Selected branch' : 'All branches'} · ${formatDate(today())}`} />
      {me.role === 'owner' && !org.isLoading && !org.data && <Card className="mb-4 border-amber-300"><p>Finish setting up your church.</p><Link className="btn btn-primary mt-2" to="/portal/setup">Run first-time setup</Link></Card>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {session.can('members.view') && <Stat label="Members" col="members" where={session.scope} to="/portal/members" />}
        {session.can('visitors.view') && <Stat label="Visitors recorded" col="visitors" where={session.scope} to="/portal/visitors" />}
        {session.can('visitors.view') && <Stat label="Visitors awaiting follow-up" col="visitors" where={[...session.scope, ['status', '==', 'new']]} to="/portal/visitors" />}
        {session.can('users.manage') && <Stat label="Accounts awaiting approval" col="users" where={[...session.scope, ['status', '==', 'pending']]} to="/portal/accounts" />}
        {session.can('departments.manage') && <Stat label="Departments" col="departments" where={session.scope} to="/portal/manage-departments" />}
        {session.can('branches.manage') && <Stat label="Branches" col="branches" where={orgWhere} to="/portal/branches" />}
        <Link to="/portal/tasks"><Card className="h-full"><p className="text-3xl font-bold">{open}</p><p className="text-sm text-slate-600">My open tasks</p></Card></Link>
      </div>
      {session.can('attendance.view') && <AttendanceSummary />}
      {session.can('finance.view') && <FinanceSummary />}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section><h2 className="mb-2 font-bold">Announcements</h2>
          {announcements.length === 0 ? <Empty>No announcements.</Empty> : announcements.map((a) => <Card key={a.id} className="mb-2"><h3 className="font-semibold">{a.title}</h3><p className="whitespace-pre-line text-sm">{a.body}</p></Card>)}</section>
        <section><h2 className="mb-2 font-bold">Upcoming events</h2>
          {upcoming.length === 0 ? <Empty>No upcoming events.</Empty> : upcoming.map((e) => <Card key={e.id} className="mb-2"><Link to={`/events/${e.id}`}><h3 className="font-semibold">{e.title}</h3></Link><p className="text-sm">{formatDate(e.date)} · {e.venue}</p></Card>)}</section>
      </div>
    </>
  );
}

function AttendanceSummary() {
  const { scope } = useSession();
  const q = useList('attendance', { where: scope, orderBy: ['date', 'desc'], limit: 500 });
  const { sessions } = summarise(q.rows);
  if (!sessions.length) return null;
  return <section className="mt-6"><h2 className="mb-2 font-bold">Recent attendance</h2>
    <Table head={['Date', 'Service', 'Total']} rows={sessions.slice(0, 5).map((s) => ({ key: s.date + s.service, cells: [formatDate(s.date), s.service, s.total] }))} /></section>;
}

function FinanceSummary() {
  const accounts = useList('financialAccounts', { where: orgWhere });
  const tx = useList('financialTransactions', { where: [...orgWhere, ['status', '==', 'posted']], orderBy: ['date', 'desc'], limit: 1000 });
  const waiting = useList('financialTransactions', { where: [...orgWhere, ['status', '==', 'submitted']], orderBy: ['date', 'desc'], limit: 100 });
  const month = today().slice(0, 7);
  const s = incomeAndExpense(accounts.rows as unknown as LedgerAccount[], (tx.rows as unknown as LedgerEntry[]).filter((t) => t.date.startsWith(month)));
  return (
    <section className="mt-6"><h2 className="mb-2 font-bold">Finance this month</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-2xl font-bold">{formatMoney(s.totalIncome)}</p><p className="text-sm">Income</p></Card>
        <Card><p className="text-2xl font-bold">{formatMoney(s.totalExpense)}</p><p className="text-sm">Expenses</p></Card>
        <Link to="/portal/finance"><Card className="h-full"><p className="text-2xl font-bold">{waiting.rows.length}</p><p className="text-sm">Awaiting approval</p></Card></Link>
      </div>
    </section>
  );
}
