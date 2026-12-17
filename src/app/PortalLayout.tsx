import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useChurch, useSession } from './auth';
import { backend } from '@/services/backend';
import { useList } from '@/services/data';
import { useBranches } from '@/components/Resource';
import { Button, Card, Loading } from '@/components/ui';

type Item = [to: string, label: string, permission?: string];
export const NAV: [string, Item[]][] = [
  ['Me', [['', 'Dashboard'], ['profile', 'My profile'], ['tasks', 'My tasks'], ['followups', 'My follow-ups'], ['departments', 'My departments'], ['messages', 'Messages'], ['notifications', 'Notifications'], ['checkin', 'Self check-in']]],
  ['People', [['members', 'Members', 'members.view'], ['visitors', 'Visitors', 'visitors.view'], ['accounts', 'Accounts', 'users.manage'], ['birthdays', 'Birthdays', 'members.view'], ['corrections', 'Corrections', 'members.update'], ['pastoral', 'Pastoral care', 'pastoral.view'], ['prayers', 'Prayer requests', 'pastoral.view']]],
  ['Operations', [['services', 'Services', 'services.manage'], ['programme', 'Programme', 'services.manage'], ['events', 'Events', 'events.manage'], ['registrations', 'Registrations', 'events.manage'], ['attendance', 'Attendance', 'attendance.view'], ['manage-departments', 'Departments', 'departments.manage'], ['meetings', 'Meetings', 'meetings.manage'], ['all-tasks', 'All tasks', 'tasks.manage']]],
  ['Content', [['announcements', 'Announcements', 'communications.publish'], ['sermons', 'Sermons', 'communications.publish'], ['media', 'Gallery', 'media.manage'], ['settings', 'Church settings', 'settings.manage']]],
  ['Administration', [['finance', 'Finance', 'finance.view'], ['branches', 'Branches', 'branches.manage'], ['roles', 'Roles', 'users.manage'], ['reports', 'Reported messages', 'users.manage'], ['audit', 'Audit log', 'audit.view']]],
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
      <div className="mx-auto max-w-md p-8"><Card>
        <h1 className="mb-2 text-xl font-bold">{session.profile.status === 'pending' ? 'Awaiting approval' : 'Account not active'}</h1>
        <p className="mb-4 text-sm">{session.profile.status === 'pending' ? 'An administrator will review your application. You will have access once it is approved.' : 'Please contact the church office.'}</p>
        <div className="flex gap-2"><Button onClick={() => session.refresh()}>Check again</Button><Button variant="secondary" onClick={() => backend.signOut()}>Sign out</Button><Link className="btn btn-ghost" to="/">Website</Link></div>
      </Card></div>
    );
  }
  return <Shell church={church.name} open={open} setOpen={setOpen} />;
}

function Shell({ church, open, setOpen }: { church: string; open: boolean; setOpen: (v: boolean) => void }) {
  const session = useSession();
  const branches = useBranches();
  const unread = useList('notifications', { where: [['userId', '==', session.profile!.id], ['read', '==', false]] }).rows.length;
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white p-3 lg:hidden print:hidden">
        <b>{church}</b>
        <Button variant="ghost" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><Menu /></Button>
      </div>
      <aside className={`${open ? 'block' : 'hidden'} border-r border-slate-200 bg-white p-3 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto print:hidden`}>
        <Link to="/" className="mb-3 hidden font-bold lg:block">{church}</Link>
        <nav aria-label="Portal">
          {NAV.map(([group, items]) => {
            const visible = items.filter(([, , p]) => !p || session.can(p));
            return visible.length ? (
              <div key={group} className="mb-3">
                <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{group}</p>
                {visible.map(([to, label]) => (
                  <NavLink key={to} to={`/portal/${to}`} end={to === ''} onClick={() => setOpen(false)}
                    className={({ isActive }) => `block rounded-lg px-2 py-1.5 text-sm ${isActive ? 'bg-blue-50 font-semibold text-(--primary)' : 'text-slate-700'}`}>
                    {label}{to === 'notifications' && unread > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{unread}</span>}
                  </NavLink>
                ))}
              </div>
            ) : null;
          })}
        </nav>
        <Button variant="secondary" className="w-full" onClick={() => backend.signOut()}>Sign out</Button>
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
