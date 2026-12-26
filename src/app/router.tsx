import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createHashRouter, Link } from 'react-router-dom';
import { useSession } from './auth';
import { PublicLayout } from '@/features/public/PublicLayout';
import * as site from '@/features/public/pages';
import { Login, Register } from '@/features/auth/pages';
import { Empty, Loading } from '@/components/ui';

const lazyNamed = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => {
  const C = lazy(async () => ({ default: (await load())[name] as ComponentType<object> }));
  return () => <Suspense fallback={<Loading />}><C /></Suspense>;
};

const PortalLayout = lazyNamed(() => import('./PortalLayout'), 'PortalLayout');
const Dashboard = lazyNamed(() => import('@/features/portal/Dashboard'), 'Dashboard');
const Profile = lazyNamed(() => import('@/features/portal/Member'), 'Profile');
const CheckIn = lazyNamed(() => import('@/features/portal/Member'), 'CheckIn');
const MyTasks = lazyNamed(() => import('@/features/portal/Member'), 'MyTasks');
const Notifications = lazyNamed(() => import('@/features/portal/Member'), 'Notifications');
const Messages = lazyNamed(() => import('@/features/portal/Messages'), 'Messages');
const MyFollowUps = lazyNamed(() => import('@/features/portal/FollowUp'), 'MyFollowUps');
const DepartmentList = lazyNamed(() => import('@/features/portal/Departments'), 'DepartmentList');
const DepartmentPortal = lazyNamed(() => import('@/features/portal/Departments'), 'DepartmentPortal');
const Attendance = lazyNamed(() => import('@/features/admin/Attendance'), 'Attendance');
const Users = lazyNamed(() => import('@/features/admin/Users'), 'Users');
const Birthdays = lazyNamed(() => import('@/features/admin/misc'), 'Birthdays');
const Media = lazyNamed(() => import('@/features/admin/misc'), 'Media');
const Settings = lazyNamed(() => import('@/features/admin/misc'), 'Settings');
const Setup = lazyNamed(() => import('@/features/admin/misc'), 'Setup');
const Roles = lazyNamed(() => import('@/features/admin/misc'), 'Roles');
const Finance = lazyNamed(() => import('@/features/finance/Finance'), 'Finance');
const Records = lazy(() => import('@/features/admin/Records'));

function Guard({ permission, children }: { permission: string; children: ReactNode }) {
  const { can } = useSession();
  return can(permission) ? <>{children}</> : <Empty>You do not have access to this page.</Empty>;
}
const guarded = (path: string, permission: string, el: ReactNode) => ({ path, element: <Guard permission={permission}>{el}</Guard> });
const records = (path: string, permission: string, name: string) => guarded(path, permission, <Suspense fallback={<Loading />}><Records key={name} name={name} /></Suspense>);

const NotFound = () => <div className="p-10 text-center"><h1 className="text-2xl font-bold">Page not found</h1><Link className="btn btn-primary mt-4" to="/">Go home</Link></div>;

export const router = createHashRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <site.Home /> }, { path: '/about', element: <site.About /> }, { path: '/branches', element: <site.Branches /> },
      { path: '/ministries', element: <site.Ministries /> }, { path: '/ministries/:id', element: <site.MinistryDetail /> }, { path: '/services', element: <site.Services /> }, { path: '/events', element: <site.Events /> },
      { path: '/events/:id', element: <site.EventDetail /> }, { path: '/announcements', element: <site.Announcements /> }, { path: '/messages', element: <site.Sermons /> },
      { path: '/celebrations', element: <site.Celebrations /> }, { path: '/gallery', element: <site.Gallery /> }, { path: '/contact', element: <site.Contact /> },
      { path: '/visit', element: <site.Visit /> }, { path: '/prayer', element: <site.Prayer /> }, { path: '/privacy', element: <site.Privacy /> }, { path: '/calendar', element: <site.Events initial="calendar" /> }, { path: '/login', element: <Login /> }, { path: '/register', element: <Register /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/portal',
    element: <PortalLayout />,
    children: [
      { index: true, element: <Dashboard /> }, { path: 'profile', element: <Profile /> }, { path: 'checkin', element: <CheckIn /> },
      { path: 'tasks', element: <MyTasks /> }, { path: 'followups', element: <MyFollowUps /> }, { path: 'notifications', element: <Notifications /> },
      { path: 'messages', element: <Messages /> }, { path: 'departments', element: <DepartmentList /> }, { path: 'departments/:id', element: <DepartmentPortal /> },
      records('members', 'members.view', 'members'), records('visitors', 'visitors.view', 'visitors'), guarded('accounts', 'users.manage', <Users />),
      guarded('birthdays', 'members.view', <Birthdays />), records('corrections', 'members.update', 'corrections'),
      records('pastoral', 'pastoral.view', 'pastoral'), records('prayers', 'pastoral.view', 'prayers'),
      records('services', 'services.manage', 'services'), records('programme', 'services.manage', 'programme'), records('events', 'events.manage', 'events'),
      records('registrations', 'events.manage', 'registrations'), guarded('attendance', 'attendance.view', <Attendance />),
      records('manage-departments', 'departments.manage', 'departments'), records('meetings', 'meetings.manage', 'meetings'), records('all-tasks', 'tasks.manage', 'tasks'),
      records('announcements', 'communications.publish', 'announcements'), records('sermons', 'communications.publish', 'sermons'),
      guarded('media', 'media.manage', <Media />), guarded('settings', 'settings.manage', <Settings />), { path: 'setup', element: <Setup /> },
      guarded('finance', 'finance.view', <Finance />), records('branches', 'branches.manage', 'branches'), guarded('roles', 'users.manage', <Roles />),
      records('reports', 'users.manage', 'reports'), records('audit', 'audit.view', 'audit'),
      { path: '*', element: <NotFound /> },
    ],
  },
]);
