import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Users, UserPlus, PhoneCall, KeyRound, Building2, MapPin, ListChecks, type LucideIcon } from 'lucide-react';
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

function Tile({ icon: Icon, value, label, to }: { icon: LucideIcon; value: ReactNode; label: string; to: string }) {
  return (
    <Link to={to} className="card flex items-center gap-4 hover:border-(--primary)">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-(--primary)/10 text-(--primary)"><Icon className="size-5" aria-hidden /></span>
      <span><span className="display block text-3xl leading-none">{value}</span><span className="text-sm text-slate-600">{label}</span></span>
    </Link>
  );
}

function Stat({ label, col, where, to, icon }: { label: string; col: string; where: Where[]; to: string; icon: LucideIcon }) {
  const q = useQuery({ queryKey: [col, 'count', where], queryFn: () => backend.count(col, where) });
  return <Tile icon={icon} value={q.isError ? '!' : q.data ?? '…'} label={label} to={to} />;
}

/** Plain SVG bar chart with a text table fallback for screen readers. */
function Bars({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 36, gap = 14, h = 120;
  return (
    <figure>
      <svg role="img" aria-label={label} viewBox={`0 0 ${Math.max(data.length, 8) * (w + gap)} ${h + 22}`} className="max-h-52 w-full max-w-xl" preserveAspectRatio="xMinYMin meet">
        {data.map((d, i) => {
          const bh = Math.round((d.value / max) * h);
          return (
            <g key={d.label + i} transform={`translate(${i * (w + gap) + gap / 2},0)`}>
              <rect x="0" y={h - bh} width={w} height={bh} rx="3" fill="#2a1a6e" />
              <text x={w / 2} y={h - bh - 4} textAnchor="middle" fontSize="10" fill="#0d0b14">{d.value}</text>
              <text x={w / 2} y={h + 14} textAnchor="middle" fontSize="9" fill="#475569">{d.label}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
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
        {session.can('members.view') && <Stat icon={Users} label="Members" col="members" where={session.scope} to="/portal/members" />}
        {session.can('visitors.view') && <Stat icon={UserPlus} label="Visitors recorded" col="visitors" where={session.scope} to="/portal/visitors" />}
        {session.can('visitors.view') && <Stat icon={PhoneCall} label="Visitors awaiting follow-up" col="visitors" where={[...session.scope, ['status', '==', 'new']]} to="/portal/visitors" />}
        {session.can('users.manage') && <Stat icon={KeyRound} label="Accounts awaiting approval" col="users" where={[...session.scope, ['status', '==', 'pending']]} to="/portal/accounts" />}
        {session.can('departments.manage') && <Stat icon={Building2} label="Departments" col="departments" where={session.scope} to="/portal/manage-departments" />}
        {session.can('branches.manage') && <Stat icon={MapPin} label="Branches" col="branches" where={orgWhere} to="/portal/branches" />}
        <Tile icon={ListChecks} value={open} label="My open tasks" to="/portal/tasks" />
      </div>
      {session.can('attendance.view') && <AttendanceSummary />}
      {session.can('finance.view') && <FinanceSummary />}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section><h2 className="display mb-3 text-2xl">Announcements</h2>
          {announcements.length === 0 ? <Empty>No announcements.</Empty> : announcements.map((a) => <Card key={a.id} className="mb-2"><h3 className="font-semibold">{a.title}</h3><p className="whitespace-pre-line text-sm">{a.body}</p></Card>)}</section>
        <section><h2 className="display mb-3 text-2xl">Upcoming events</h2>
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
  const recent = sessions.slice(0, 8).reverse();
  return <section className="mt-6"><h2 className="display mb-3 text-2xl">Recent attendance</h2>
    <Card className="mb-3"><Bars label="Attendance for the most recent services" data={recent.map((x) => ({ label: x.date.slice(5, 10).split('-').reverse().join('/'), value: x.total }))} /></Card>
    <Table head={['Date', 'Service', 'Total']} rows={sessions.slice(0, 5).map((s) => ({ key: s.date + s.service, cells: [formatDate(s.date), s.service, s.total] }))} /></section>;
}

function FinanceSummary() {
  const accounts = useList('financialAccounts', { where: orgWhere });
  const tx = useList('financialTransactions', { where: [...orgWhere, ['status', '==', 'posted']], orderBy: ['date', 'desc'], limit: 1000 });
  const waiting = useList('financialTransactions', { where: [...orgWhere, ['status', '==', 'submitted']], orderBy: ['date', 'desc'], limit: 100 });
  const month = today().slice(0, 7);
  const s = incomeAndExpense(accounts.rows as unknown as LedgerAccount[], (tx.rows as unknown as LedgerEntry[]).filter((t) => t.date.startsWith(month)));
  return (
    <section className="mt-6"><h2 className="display mb-3 text-2xl">Finance this month</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="display text-3xl">{formatMoney(s.totalIncome)}</p><p className="text-sm text-slate-600">Income</p></Card>
        <Card><p className="display text-3xl">{formatMoney(s.totalExpense)}</p><p className="text-sm text-slate-600">Expenses</p></Card>
        <Link to="/portal/finance"><Card className="h-full"><p className="display text-3xl">{waiting.rows.length}</p><p className="text-sm text-slate-600">Awaiting approval</p></Card></Link>
      </div>
    </section>
  );
}
