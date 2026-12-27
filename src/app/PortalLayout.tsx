import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, PanelLeftClose, PanelLeftOpen, LayoutDashboard, UserRound, ListChecks, HeartHandshake, Building2, MessageSquare, Bell, QrCode, Users, UserPlus, KeyRound, Cake, FilePenLine, HandHeart, Sparkles, CalendarClock, ClipboardList, CalendarDays, Ticket, CalendarCheck, Network, Presentation, Megaphone, Mic, Images, Settings, Landmark, MapPin, Shield, Flag, ScrollText, LogOut, Circle, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  '': LayoutDashboard, profile: UserRound, tasks: ListChecks, followups: HeartHandshake, departments: Building2, messages: MessageSquare, notifications: Bell, checkin: QrCode,
  members: Users, visitors: UserPlus, accounts: KeyRound, birthdays: Cake, corrections: FilePenLine, pastoral: HandHeart, prayers: Sparkles,
  services: CalendarClock, programme: ClipboardList, events: CalendarDays, registrations: Ticket, attendance: CalendarCheck, 'manage-departments': Network, meetings: Presentation, 'all-tasks': ListChecks,
  announcements: Megaphone, sermons: Mic, media: Images, settings: Settings, finance: Landmark, branches: MapPin, roles: Shield, reports: Flag, audit: ScrollText,
};
import { useChurch, useSession } from './auth';
import { backend } from '@/services/backend';
import { useList } from '@/services/data';
import { useBranches } from '@/components/Resource';
import { Button, Card, Loading, Success } from '@/components/ui';
import { Form } from '@/components/Form';
import { APPLICATION_FIELDS, cleanApplication } from '@/features/auth/application';

type Item = [to: string, label: string, permission?: string];
export const NAV: [string, Item[]][] = [
  ['Overview', [['', 'Dashboard']]],
  ['My space', [['profile', 'My profile'], ['tasks', 'My tasks'], ['followups', 'My follow-ups'], ['departments', 'My departments'], ['messages', 'Messages'], ['notifications', 'Notifications'], ['checkin', 'Self check-in']]],
  ['People', [['members', 'Members', 'members.view'], ['accounts', 'Accounts', 'users.manage'], ['visitors', 'Visitors', 'visitors.view'], ['corrections', 'Corrections', 'members.update'], ['pastoral', 'Pastoral care', 'pastoral.view'], ['prayers', 'Prayer requests', 'pastoral.view']]],
  ['Church operations', [['attendance', 'Attendance', 'attendance.view'], ['services', 'Services', 'services.manage'], ['programme', 'Programme', 'services.manage'], ['events', 'Events', 'events.manage'], ['registrations', 'Registrations', 'events.manage'], ['branches', 'Branches', 'branches.manage'], ['manage-departments', 'Departments', 'departments.manage']]],
  ['Communication', [['announcements', 'Announcements', 'communications.publish'], ['sermons', 'Sermons', 'communications.publish'], ['media', 'Gallery', 'media.manage'], ['birthdays', 'Celebrations', 'members.view']]],
  ['Administration', [['meetings', 'Meetings', 'meetings.manage'], ['all-tasks', 'All tasks', 'tasks.manage'], ['roles', 'Roles', 'users.manage'], ['reports', 'Reported messages', 'users.manage'], ['settings', 'Church settings', 'settings.manage'], ['audit', 'Audit log', 'audit.view']]],
  ['Finance', [['finance', 'Finance', 'finance.view']]],
];

export function PortalLayout() {
  const session = useSession();
  const church = useChurch();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  if (session.loading) return <Loading />;
  if (!session.user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (!session.profile) return <Navigate to="/register" replace />;
  if (!session.active) {
    return (
      <div className="mx-auto max-w-2xl p-4 sm:p-8"><Card>
        <h1 className="display mb-2 text-2xl">{{ pending: 'Awaiting approval', rejected: 'Application not approved', disabled: 'Account disabled' }[session.profile.status as string] ?? 'Account not active'}</h1>
        <p className="mb-4 text-sm text-slate-700">{{
          pending: 'An administrator will review your application. You will have access once it is approved. Use "Check again" after you hear from the church.',
          rejected: 'Your application was not approved. If you think this is a mistake, please contact the church office.',
          disabled: 'This account has been disabled. Please contact the church office to have it reviewed.',
        }[session.profile.status as string] ?? 'Please contact the church office.'}</p>
        {session.profile.status === 'pending' && <MyApplication />}
        <div className="mt-4 flex gap-2"><Button onClick={() => session.refresh()}>Check again</Button><Button variant="secondary" onClick={() => backend.signOut()}>Sign out</Button><Link className="btn btn-ghost" to="/">Website</Link></div>
      </Card></div>
    );
  }
  return <Shell church={church.name} open={open} setOpen={setOpen} />;
}

function Shell({ church: name, open, setOpen }: { church: string; open: boolean; setOpen: (v: boolean) => void }) {
  const session = useSession();
  const branches = useBranches();
  const unread = useList('notifications', { where: [['userId', '==', session.profile!.id], ['read', '==', false]] }).rows.length;
  const church = useChurch();
  const [narrow, setNarrow] = useState(() => { try { return localStorage.getItem('kd-sidebar') === 'narrow'; } catch { return false; } });
  const toggleNarrow = () => setNarrow((v) => { try { localStorage.setItem('kd-sidebar', v ? 'wide' : 'narrow'); } catch { /* storage unavailable */ } return !v; });
  return (
    <div className={`min-h-screen bg-(--paper) lg:grid ${narrow ? 'lg:grid-cols-[4.5rem_1fr]' : 'lg:grid-cols-[16rem_1fr]'}`}>
      <div className="ink flex items-center justify-between gap-3 p-3 lg:hidden print:hidden">
        <Link to="/" className="flex min-w-0 items-center gap-2">{church.logoUrl && <img src={church.logoUrl} alt="" className="seal size-8" />}<b className="display truncate text-white">{name}</b></Link>
        <Button variant="ghost" className="text-white" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><Menu /></Button>
      </div>
      <aside className={`${open ? 'block' : 'hidden'} ink p-3 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto print:hidden`}>
        <Link to="/" className="mb-5 hidden items-center gap-3 px-1 pt-1 lg:flex">
          {church.logoUrl && <img src={church.logoUrl} alt="" className="seal size-10 shrink-0" />}
          <span className={`display text-base leading-tight text-white ${narrow ? 'lg:hidden' : ''}`}>{name}</span>
        </Link>
        <nav aria-label="Portal">
          {NAV.map(([group, items]) => {
            const visible = items.filter(([, , p]) => !p || session.can(p));
            return visible.length ? (
              <div key={group} className="mb-4">
                <p className={`px-2 pb-1 text-xs font-semibold text-slate-400 ${narrow ? 'lg:hidden' : ''}`}>{group}</p>
                {visible.map(([to, label]) => {
                  const Icon = ICONS[to] ?? Circle;
                  return (
                    <NavLink key={to} to={`/portal/${to}`} end={to === ''} title={narrow ? label : undefined} onClick={() => setOpen(false)}
                      className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm ${isActive ? 'bg-white/12 font-semibold text-(--gold)' : 'text-slate-300 hover:bg-white/8 hover:text-white'}`}>
                      <Icon className="size-4 shrink-0" aria-hidden />
                      <span className={narrow ? 'lg:sr-only' : ''}>{label}</span>
                      {to === 'notifications' && unread > 0 && <span className="ml-auto rounded-full bg-red-600 px-1.5 text-xs text-white">{unread}</span>}
                    </NavLink>
                  );
                })}
              </div>
            ) : null;
          })}
        </nav>
        <Button variant="secondary" className="w-full" onClick={() => backend.signOut()}><LogOut className="size-4" aria-hidden /> <span className={narrow ? 'lg:sr-only' : ''}>Sign out</span></Button>
        <Button variant="ghost" className="mt-2 hidden w-full text-slate-300 lg:inline-flex" aria-pressed={narrow} aria-label={narrow ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleNarrow}>{narrow ? <PanelLeftOpen className="size-4" /> : <><PanelLeftClose className="size-4" /> Collapse</>}</Button>
      </aside>
      <main className="min-w-0 p-4 lg:p-8">
        {session.staff && branches.length > 0 && (
          <label className="mb-4 flex items-center gap-2 text-sm print:hidden">Branch
            <select className="input w-auto" value={session.branch} onChange={(e) => session.setBranch(e.target.value)}>
              {session.orgWide && <option value="">All branches</option>}
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        <Outlet key={session.branch} />
      </main>
    </div>
  );
}

/** Lets someone with a pending application add to or correct their details while they wait. */
function MyApplication() {
  const session = useSession();
  const me = session.profile!;
  const [saved, setSaved] = useState(false);
  return (
    <details className="mb-2 rounded-xl border border-(--line) p-4" open>
      <summary className="cursor-pointer font-semibold">My application details</summary>
      <p className="my-2 text-sm text-slate-700">The administrator sees these when reviewing your application. Add or correct anything you like.</p>
      {saved && <Success>Saved.</Success>}
      <Form submitLabel="Save my details" initial={{ displayName: me.displayName, phone: me.phone ?? '', ...(me.application ?? {}) }}
        fields={[{ name: 'displayName', label: 'Full name', required: true, max: 100 }, { name: 'phone', label: 'Phone', type: 'tel', max: 30 }, ...APPLICATION_FIELDS]}
        onSubmit={async (v) => {
          await backend.update('users', me.id, { displayName: v.displayName, phone: v.phone, application: cleanApplication(v) });
          setSaved(true);
          session.refresh();
        }} />
    </details>
  );
}
