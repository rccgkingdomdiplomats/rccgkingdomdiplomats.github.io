import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useChurch, useSession } from '@/app/auth';

const NAV: [string, string][] = [
  ['/', 'Home'], ['/about', 'About'], ['/services', 'Services'], ['/events', 'Events'], ['/announcements', 'News'],
  ['/ministries', 'Ministries'], ['/branches', 'Branches'], ['/messages', 'Messages'], ['/celebrations', 'Celebrations'],
  ['/gallery', 'Gallery'], ['/contact', 'Contact'],
];

export function PublicLayout() {
  const church = useChurch();
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const links = NAV.map(([to, label]) => (
    <NavLink key={to} to={to} end onClick={() => setOpen(false)}
      className={({ isActive }) => `rounded px-2 py-1 text-sm ${isActive ? 'font-semibold text-(--primary)' : 'text-slate-600 hover:text-slate-900'}`}>
      {label}
    </NavLink>
  ));
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-bold">
            {church.logoUrl && <img src={church.logoUrl} alt="" className="size-9 rounded" />}
            <span className="leading-tight">{church.name}</span>
          </Link>
          <nav aria-label="Main" className="ml-auto hidden flex-wrap gap-1 xl:flex">{links}</nav>
          <Link to={user ? '/portal' : '/login'} className="btn btn-primary ml-auto whitespace-nowrap xl:ml-2">{user ? 'My portal' : 'Sign in'}</Link>
          <button type="button" className="btn btn-ghost xl:hidden" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && <nav aria-label="Main" className="grid grid-cols-2 gap-1 border-t border-slate-100 p-3 xl:hidden">{links}</nav>}
      </header>
      <main id="main" tabIndex={-1} className="flex-1"><Outlet /></main>
      <footer className="mt-12 bg-slate-900 px-4 py-8 text-sm text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-6">
          <div>
            <div className="mb-2 flex items-center gap-2">{church.parentLogoUrl && <img src={church.parentLogoUrl} alt="RCCG" className="size-10 rounded-full bg-white p-0.5" />}<p className="font-semibold text-white">{church.fullName}</p></div>
            <p>{church.address}</p>
            <p>{[church.phone, church.email].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex flex-wrap items-start gap-4">
            {church.facebook && <a href={church.facebook} target="_blank" rel="noreferrer">Facebook</a>}
            {church.youtube && <a href={church.youtube} target="_blank" rel="noreferrer">YouTube</a>}
            {church.instagram && <a href={church.instagram} target="_blank" rel="noreferrer">Instagram</a>}
            {church.threads && <a href={church.threads} target="_blank" rel="noreferrer">Threads</a>}
            <Link to="/visit">Plan a visit</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
