import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { useChurch, useSession } from '@/app/auth';

const MAIN: [string, string][] = [['/about', 'About'], ['/ministries', 'Ministries'], ['/services', 'Services'], ['/events', 'Events'], ['/messages', 'Messages'], ['/announcements', 'News'], ['/contact', 'Contact']];
const MORE: [string, string][] = [['/branches', 'Branches'], ['/calendar', 'Calendar'], ['/celebrations', 'Celebrations'], ['/gallery', 'Gallery'], ['/prayer', 'Prayer requests'], ['/privacy', 'Privacy'], ['/visit', 'Plan a visit']];

export function Crest({ src, className = '' }: { src?: string; className?: string }) {
  return src ? <img src={src} alt="" className={`seal object-cover ${className}`} /> : null;
}

export function PublicLayout() {
  const church = useChurch();
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const home = useLocation().pathname === '/';
  const link = (to: string, label: string) => (
    <NavLink key={to} to={to} end onClick={() => setOpen(false)}
      className={({ isActive }) => `rounded-lg px-2.5 py-1.5 text-sm ${isActive ? 'bg-(--primary)/10 font-semibold text-(--primary)' : 'text-slate-700 hover:text-(--primary)'}`}>{label}</NavLink>
  );
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-2" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header className="sticky top-0 z-30 h-0">
        <div className="mx-auto max-w-6xl px-3 pt-3">
          <div className="glass rounded-2xl">
            <div className="flex items-center gap-3 px-3 py-2 sm:px-4">
              <Link to="/" className="flex min-w-0 items-center gap-3">
                <Crest src={church.logoUrl} className="size-10 shrink-0" />
                <span className="display truncate text-base text-(--ink) sm:text-lg">{church.name}</span>
              </Link>
              <nav aria-label="Main" className="ml-auto hidden items-center xl:flex">{MAIN.map(([t, l]) => link(t, l))}</nav>
              <Link to="/visit" className="btn btn-primary ml-auto hidden whitespace-nowrap xl:ml-2 xl:inline-flex">Plan a visit</Link>
              <Link to={user ? '/portal' : '/login'} className="btn btn-secondary ml-auto whitespace-nowrap xl:ml-0">{user ? 'My portal' : 'Sign in'}</Link>
              <button type="button" className="btn text-(--ink) xl:hidden" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
            </div>
            {open && <nav aria-label="Main" className="grid grid-cols-2 gap-1 border-t border-(--line) p-3 xl:hidden">{[...MAIN, ...MORE].map(([t, l]) => link(t, l))}</nav>}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={`flex-1 bg-white ${home ? '' : 'pt-20'}`}><Outlet /></main>
      <footer className="ink relative overflow-hidden px-4 py-12 text-sm text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="flex gap-4">
            {church.parentLogoUrl && <img src={church.parentLogoUrl} alt="RCCG" className="size-14 shrink-0 rounded-full bg-white p-0.5" />}
            <div><p className="display text-lg text-white">{church.fullName}</p><p className="mt-1 italic text-(--gold)">{church.tagline}</p><p className="mt-1 max-w-xs">{church.address}</p><p>{[church.phone, church.email].filter(Boolean).join('  ·  ')}</p></div>
          </div>
          <nav aria-label="Footer" className="grid content-start gap-1">{[...MAIN, ...MORE].slice(0, 6).map(([t, l]) => <Link key={t} to={t} className="hover:text-white">{l}</Link>)}</nav>
          <div className="grid content-start gap-1">
            {church.facebook && <a className="hover:text-white" href={church.facebook} target="_blank" rel="noreferrer">Facebook</a>}
            {church.instagram && <a className="hover:text-white" href={church.instagram} target="_blank" rel="noreferrer">Instagram</a>}
            {church.threads && <a className="hover:text-white" href={church.threads} target="_blank" rel="noreferrer">Threads</a>}
            {church.youtube && <a className="hover:text-white" href={church.youtube} target="_blank" rel="noreferrer">YouTube</a>}
            {MORE.map(([t, l]) => <Link key={t} to={t} className="hover:text-white">{l}</Link>)}
            <Link to={user ? '/portal' : '/login'} className="hover:text-white">Member portal</Link>
          </div>
        </div>
        <hr className="rule-gold mx-auto mt-10 max-w-6xl" />
        <p className="mx-auto mt-4 max-w-6xl text-xs text-slate-400">{church.fullName}</p>
      </footer>
    </div>
  );
}
