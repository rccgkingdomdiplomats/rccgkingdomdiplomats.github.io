import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useChurch } from '@/app/auth';
import { useSeo } from '@/app/seo';
import { Crest } from './PublicLayout';
import { emailChurch } from '@/services/notify';
import { Carousel, type Slide } from '@/components/Carousel';
import { backend } from '@/services/backend';
import { orgWhere, useDoc, useList } from '@/services/data';
import { env } from '@/config/env';
import type { Row, Where } from '@/services/types';
import { addDays, formatDate, today, weekdayOf, WEEKDAYS } from '@/utils/format';
import { daysUntilBirthday } from '@/utils/birthdays';
import { Form, type Field } from '@/components/Form';
import { Button, Card, Empty, ErrorNote, Loading, ShareButtons, Success } from '@/components/ui';
import { Calendar } from '@/components/Calendar';

const PUBLISHED: Where[] = [...orgWhere, ['published', '==', true]];
const PUBLIC = [...orgWhere, ['public', '==', true]] as Where[];

const usePublished = (col: string) => useList(col, { where: PUBLISHED });
const useUpcomingEvents = () => {
  const q = usePublished('events');
  const now = today();
  return { ...q, rows: q.rows.filter((e) => (e.endDate || e.date) >= now && e.status !== 'archived').sort((a, b) => a.date.localeCompare(b.date)) };
};
const useNews = () => {
  const q = useList('announcements', { where: [...PUBLISHED, ['audience', '==', 'public']] });
  const now = today();
  return { ...q, rows: q.rows.filter((a) => (!a.publishDate || a.publishDate <= now) && (!a.expiryDate || a.expiryDate >= now)).sort((a, b) => (b.publishDate ?? '').localeCompare(a.publishDate ?? '')) };
};
const useBirthdays = () => {
  const q = useList('birthdayPublications', { where: orgWhere });
  const now = today();
  const rows = q.rows.map((r) => ({ ...r, days: daysUntilBirthday(`2000-${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`, now) }))
    .filter((r) => r.days <= 7).sort((a, b) => a.days - b.days);
  return { ...q, rows: rows as (Row & { days: number })[] };
};

export function Page({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  useSeo(title, intro);
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="display text-4xl sm:text-5xl">{title}</h1>
      <hr className="rule-gold mt-4 w-40" />
      {intro && <p className="mt-4 max-w-2xl text-lg text-slate-600">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}

function Listing({ q, empty, children }: { q: { isLoading: boolean; error: unknown; rows: Row[] }; empty: string; children: (row: Row) => ReactNode }) {
  if (!backend.configured) return <Empty>{empty}</Empty>;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  return q.rows.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{q.rows.map(children)}</div> : <Empty>{empty}</Empty>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EventCard = (e: Row) => (
  <Link key={e.id} to={`/events/${e.id}`} className="group grid grid-cols-[4.5rem_1fr] items-center gap-4 py-4 sm:grid-cols-[5.5rem_1fr_auto]">
    <div className="text-center leading-none">
      <p className="display text-4xl text-(--primary)">{e.date?.slice(8, 10)}</p>
      <p className="mt-1 text-sm font-semibold text-(--accent)">{MONTHS[Number(e.date?.slice(5, 7)) - 1]} {e.date?.slice(0, 4)}</p>
    </div>
    <div className="flex min-w-0 items-center gap-4">
      {e.posterUrl && <img src={e.posterUrl} alt="" loading="lazy" className="hidden size-20 shrink-0 rounded-xl object-cover sm:block" />}
      <div className="min-w-0">
        <h3 className="text-lg font-semibold group-hover:underline">{e.title}</h3>
        <p className="text-sm text-slate-600">{[[e.startTime, e.endTime].filter(Boolean).join(' to '), e.venue].filter(Boolean).join(' at ')}</p>
        {e.description && <p className="mt-1 line-clamp-2 max-w-prose text-sm text-slate-600">{e.description}</p>}
        {e.status === 'cancelled' && <p className="text-sm font-semibold text-red-700">Cancelled</p>}
      </div>
    </div>
    {e.registrationOpen && e.status !== 'cancelled' && <span className="btn btn-secondary hidden sm:inline-flex">Register</span>}
  </Link>
);
const NewsCard = (a: Row) => (
  <article key={a.id} className="grid gap-1 py-5 sm:grid-cols-[8rem_1fr] sm:gap-6">
    <p className="text-sm font-semibold text-(--accent)">{formatDate(a.publishDate)}</p>
    <div>
      <h3 className="text-lg font-semibold">{a.title}</h3>
      <p className="my-2 max-w-prose whitespace-pre-line text-slate-700">{a.body}</p>
      <ShareButtons title={a.title} path="/announcements" />
    </div>
  </article>
);
const ServiceCard = (s: Row) => (
  <div key={s.id} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr_auto] sm:items-baseline sm:gap-6">
    <p className="display text-2xl text-(--primary)">{s.recurrence === 'weekly' ? WEEKDAYS[Number(s.weekday)] ?? '' : formatDate(s.date)}</p>
    <div>
      <h3 className="font-semibold">{s.name}</h3>
      {s.description && <p className="max-w-prose text-sm text-slate-600">{s.description}</p>}
      {s.venue && <p className="text-sm text-slate-600">{s.venue}</p>}
      {s.status === 'cancelled' && <p className="text-sm font-semibold text-red-700">Cancelled</p>}
    </div>
    <p className="font-semibold tabular-nums">{[s.startTime, s.endTime].filter(Boolean).join(' to ')}</p>
  </div>
);

/** Next date a weekly service meets, or the date of a one-off service, in church time. */
export function nextMeeting(s: Row, from = today()): string | null {
  if (s.status === 'cancelled' || s.status === 'archived') return null;
  if (s.recurrence !== 'weekly') return s.date && s.date >= from ? s.date : null;
  const ahead = (Number(s.weekday) - weekdayOf(from) + 7) % 7;
  return addDays(from, ahead);
}

function Band({ title, to, children, tone = 'white' }: { title: string; to?: string; children: ReactNode; tone?: 'white' | 'paper' }) {
  return (
    <section className={tone === 'paper' ? 'bg-(--paper)' : ''}>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-14 lg:grid-cols-[14rem_1fr] lg:gap-12">
        <div>
          <h2 className="section-title">{title}</h2>
          {to && <Link className="mt-2 inline-block text-sm font-semibold text-(--primary) underline underline-offset-4" to={to}>See all</Link>}
        </div>
        <div>{children}</div>
      </div>
    </section>
  );
}

function Rows({ q, empty, children }: { q: { isLoading: boolean; error: unknown; rows: Row[] }; empty: string; children: (row: Row) => ReactNode }) {
  if (!backend.configured) return <Empty>{empty}</Empty>;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  return q.rows.length ? <div className="ledger">{q.rows.map(children)}</div> : <Empty>{empty}</Empty>;
}

export function Home() {
  const church = useChurch();
  useSeo();
  const ministries = useList('departments', { where: PUBLIC });
  const photos = useList('mediaAssets', { where: [...orgWhere, ['approved', '==', true], ['homepage', '==', true]] });
  const events = useUpcomingEvents();
  const news = useNews();
  const services = usePublished('services');
  const sermons = usePublished('sermons');
  const birthdays = useBirthdays();
  const branches = useList('branches', { where: PUBLIC });
  const programme = usePublished('serviceAssignments');
  const latest = [...sermons.rows].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  const nextProgramme = programme.rows.filter((p) => p.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  const upcomingGraphics: (Slide & { on: string })[] = [
    ...programme.rows.filter((p) => p.flyerUrl && p.date >= today()).map((p) => ({
      id: `p-${p.id}`, on: p.date, image: p.flyerUrl as string, alt: `Programme graphic: ${p.theme || p.serviceName}, ${formatDate(p.date)}`,
      caption: <div><p className="text-sm font-semibold text-(--gold)">{formatDate(p.date)}</p><p className="display text-2xl sm:text-3xl">{p.theme || p.serviceName}</p>
        {p.preacher && <p className="text-sm text-slate-200">Preacher: {p.preacher}</p>}<Link className="mt-2 inline-block text-sm font-semibold underline underline-offset-4" to="/services">Service times</Link></div>,
    })),
    ...events.rows.filter((e) => e.posterUrl && e.status !== 'cancelled').map((e) => ({
      id: `e-${e.id}`, on: e.date, image: e.posterUrl as string, alt: `Poster: ${e.title}, ${formatDate(e.date)}`,
      caption: <div><p className="text-sm font-semibold text-(--gold)">{formatDate(e.date)}{e.startTime ? `, ${e.startTime}` : ''}</p><p className="display text-2xl sm:text-3xl">{e.title}</p>
        {e.venue && <p className="text-sm text-slate-200">{e.venue}</p>}<Link className="mt-2 inline-block text-sm font-semibold underline underline-offset-4" to={`/events/${e.id}`}>{e.registrationOpen ? 'Details and registration' : 'View details'}</Link></div>,
    })),
  ].sort((a, b) => a.on.localeCompare(b.on)).slice(0, 8);
  const lifeSlides: Slide[] = [...photos.rows].sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)).slice(0, 12)
    .map((m) => ({ id: m.id, image: m.url, alt: m.title, caption: <p className="display text-xl">{m.title}</p> }));
  const weekly = services.rows.filter((s) => s.status !== 'archived' && (s.recurrence === 'weekly' || s.date >= today()));
  const next = weekly.map((s) => ({ s, on: nextMeeting(s) })).filter((x) => x.on).sort((a, b) => a.on!.localeCompare(b.on!))[0];
  return (
    <>
      <section className="hero-ink" data-bg={church.heroImageUrl ? '' : undefined} style={church.heroImageUrl ? ({ '--hero-image': `url(${JSON.stringify(church.heroImageUrl)})` } as React.CSSProperties) : undefined}>
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-24 pt-32 sm:pt-36 lg:grid-cols-[1.2fr_1fr]">
          <span className="orb -left-10 top-40 size-72" aria-hidden /><span className="orb bottom-0 right-1/3 size-56" aria-hidden style={{ animationDelay: '-6s' }} />
          <div>
            <h1 className="display text-4xl text-white sm:text-5xl lg:text-6xl">{church.name}</h1>
            <p className="display mt-4 text-xl font-normal italic text-(--gold) sm:text-2xl">{church.tagline}</p>
            <p className="mt-5 max-w-md text-lg text-slate-200">{church.welcome}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link className="btn btn-gold" to="/visit">Plan a visit</Link>
              <Link className="btn btn-outline-light" to="/services">Service times</Link>
            </div>
          </div>
          <div className="order-first mx-auto w-48 sm:w-60 lg:order-none lg:w-80">
            <Crest src={church.logoUrl} className="float-slow aspect-square w-full" />
          </div>
        </div>
      </section>
      <div className="relative z-10 mx-auto -mt-12 max-w-6xl px-4">
        <dl className="glass grid gap-px overflow-hidden rounded-2xl text-sm sm:grid-cols-3 sm:divide-x sm:divide-(--line)">
          <div className="p-5"><dt className="text-slate-600">Next gathering</dt>
            <dd className="mt-0.5 font-semibold">{next ? `${WEEKDAYS[weekdayOf(next.on!)]} ${formatDate(next.on!).slice(0, 5)}, ${next.s.startTime || ''} ${next.s.name}` : 'Service times coming soon'}</dd></div>
          <div className="p-5"><dt className="text-slate-600">Where</dt><dd className="mt-0.5 font-semibold">{next?.s.venue || church.address || 'Address coming soon'}</dd></div>
          <div className="p-5"><dt className="text-slate-600">Questions</dt><dd className="mt-0.5 font-semibold">{church.phone || church.email || <Link to="/contact">Contact us</Link>}</dd></div>
        </dl>
      </div>

      {upcomingGraphics.length > 0 && (
        <section className="mx-auto max-w-5xl px-4 pt-14" aria-labelledby="coming-up"><h2 id="coming-up" className="section-title mb-4">Coming up</h2>
          <Carousel slides={upcomingGraphics} label="Coming up at church" fit="contain" interval={7000} /></section>
      )}

      {nextProgramme && (
        <div className="border-b border-(--line) bg-(--paper)"><div className="mx-auto flex max-w-6xl flex-wrap items-baseline gap-x-6 gap-y-1 px-4 py-4">
          <p className="font-semibold text-(--accent)">{formatDate(nextProgramme.date)}</p>
          <p className="display text-xl">{nextProgramme.theme || nextProgramme.serviceName}</p>
          <p className="text-sm text-slate-600">{[nextProgramme.preacher && `Preacher: ${nextProgramme.preacher}`, nextProgramme.coordinator && `Service leader: ${nextProgramme.coordinator}`].filter(Boolean).join('   ')}</p>
        </div></div>
      )}

      {church.about && (
        <Band title="A place to grow, belong and fulfil purpose">
          <p className="max-w-prose whitespace-pre-line text-lg leading-relaxed text-slate-700">{church.about.length > 420 ? `${church.about.slice(0, 420).trimEnd()}…` : church.about}</p>
          <Link className="btn btn-secondary mt-5" to="/about">Read more about us</Link>
        </Band>
      )}

      {lifeSlides.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-14" aria-labelledby="life"><h2 id="life" className="section-title mb-4">Life at church</h2>
          <Carousel slides={lifeSlides} label="Photographs from church life" />
        </section>
      )}

      <Band title="When we gather" to="/services">
        <Rows q={{ ...services, rows: weekly }} empty="Service times will be published soon.">{ServiceCard}</Rows>
      </Band>

      {(church.vision || church.mission) ? (
        <section className="ink"><div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2">
          {church.vision && <div><h2 className="display text-2xl text-(--gold)">Vision</h2><p className="display mt-3 text-2xl font-normal leading-snug text-white sm:text-3xl">{church.vision}</p></div>}
          {church.mission && <div><h2 className="display text-2xl text-(--gold)">Mission</h2><p className="display mt-3 text-2xl font-normal leading-snug text-white sm:text-3xl">{church.mission}</p></div>}
        </div></section>
      ) : church.missionVision && (
        <section className="ink"><div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 lg:grid-cols-[14rem_1fr]">
          <h2 className="display text-3xl text-(--gold)">Mission and vision</h2>
          <ol className="max-w-3xl list-decimal space-y-3 pl-6 text-lg text-white marker:text-(--gold)">{church.missionVision.split('\n').filter(Boolean).map((l: string) => <li key={l}>{l}</li>)}</ol>
        </div></section>
      )}

      {ministries.rows.length > 0 && (
        <Band title="Our ministries" to="/ministries" tone="paper">
          <div className="grid gap-4 sm:grid-cols-2">{ministries.rows.slice(0, 6).map((d) => (
            <Link key={d.id} to={`/ministries/${d.id}`} className="card block hover:border-(--primary)">
              <h3 className="display text-xl">{d.name}</h3>
              {d.description && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{d.description}</p>}
              {d.meetingSchedule && <p className="mt-2 text-sm font-semibold text-(--accent)">{d.meetingSchedule}</p>}
            </Link>))}
          </div>
        </Band>
      )}

      <Band title="Upcoming events" to="/events"><Rows q={{ ...events, rows: events.rows.slice(0, 4) }} empty="No upcoming events yet.">{EventCard}</Rows></Band>
      <Band title="News" to="/announcements" tone="paper"><Rows q={{ ...news, rows: news.rows.slice(0, 3) }} empty="No announcements at the moment.">{NewsCard}</Rows></Band>

      {latest && (
        <Band title="Latest message" to="/messages">
          <div className="grid gap-5 sm:grid-cols-[16rem_1fr] sm:items-center">
            {latest.thumbnailUrl && <img src={latest.thumbnailUrl} alt="" className="aspect-video w-full rounded-lg object-cover" />}
            <div><p className="text-sm font-semibold text-(--accent)">{formatDate(latest.date)}</p><h3 className="display text-3xl">{latest.title}</h3><p className="text-slate-600">{latest.speaker}</p>
              {latest.mediaUrl && <a className="btn btn-primary mt-4" href={latest.mediaUrl} target="_blank" rel="noreferrer">Watch or listen</a>}</div>
          </div>
        </Band>
      )}

      {(birthdays.rows.length > 0 || branches.rows.length > 0) && (
        <Band title="Our family" tone="paper">
          {birthdays.rows.length > 0 && <p className="display mb-6 text-2xl">Happy birthday to {birthdays.rows.map((b) => b.name).join(', ')}.</p>}
          {branches.rows.length > 0 && <div className="ledger">{branches.rows.map((b) => <div key={b.id} className="grid gap-1 py-4 sm:grid-cols-[14rem_1fr]"><h3 className="font-semibold">{b.name}</h3><p className="text-slate-600">{b.address}</p></div>)}</div>}
        </Band>
      )}

      <Band title="How can we pray with you?">
        <p className="max-w-prose text-lg text-slate-700">Share what is on your heart. Your request is private: only authorised pastoral team members can read it, and it is never shown on this website.</p>
        <Link className="btn btn-primary mt-5" to="/prayer">Send a prayer request</Link>
      </Band>

      <section className="hero-ink"><div className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 className="display text-3xl sm:text-4xl">Live as an Ambassador of the Kingdom</h2>
        <p className="mx-auto mt-3 max-w-md text-slate-200">We would love to welcome you, whether you are visiting for the first time or looking for a church family.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link className="btn btn-gold" to="/visit">Plan a visit</Link>
          <Link className="btn btn-outline-light" to="/ministries">Explore our ministries</Link>
          <Link className="btn btn-outline-light" to="/contact">Contact us</Link>
        </div>
      </div></section>
    </>
  );
}

export function About() {
  const c = useChurch();
  useSeo(`About ${c.name}`, c.about || undefined);
  const parts: [string, string][] = ([['Who we are', c.about], ['Vision', c.vision], ['Mission', c.mission], ['Mission and vision', c.vision || c.mission ? '' : c.missionVision], ['Core values', c.coreValues], ['What we believe', c.beliefs], ['Our story', c.history], ['Leadership', c.leadership]] as [string, string][]).filter(([, t]) => t);
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="display text-4xl sm:text-5xl">About {c.name}</h1>
      <hr className="rule-gold mt-4 w-40" />
      <p className="display mt-4 text-xl italic text-(--accent)">{c.tagline}</p>
      {parts.length ? (
        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_20rem]">
          <div className="ledger">{parts.map(([h, t]) => (
            <section key={h} className="grid gap-2 py-8 md:grid-cols-[10rem_1fr] md:gap-8">
              <h2 className="display text-2xl text-(--primary)">{h}</h2>
              {h === 'Mission and vision' ? <ol className="max-w-prose list-decimal space-y-2 pl-6 text-lg leading-relaxed text-slate-700">{t.split('\n').filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ol> : <p className="max-w-prose whitespace-pre-line text-lg leading-relaxed text-slate-700">{t}</p>}
            </section>))}
          </div>
          <aside className="card h-fit">
            <div className="flex items-center gap-4">
              {c.parentLogoUrl && <img src={c.parentLogoUrl} alt="The Redeemed Christian Church of God" className="size-16 rounded-full" />}
              <div><h2 className="font-semibold">Part of RCCG</h2><p className="text-sm text-slate-600">We are a parish family of The Redeemed Christian Church of God.</p></div>
            </div>
          </aside>
        </div>
      ) : <div className="mt-8"><Empty>Information about our church will be published soon.</Empty></div>}
    </div>
  );
}

export function Branches() {
  const q = useList('branches', { where: PUBLIC });
  const services = usePublished('services');
  return (
    <Page title="Our branches" intro="Find the branch nearest you.">
      <Listing q={q} empty="Branch details will be published soon.">{(b) => {
        const mine = services.rows.filter((s) => s.branchId === b.id && s.status !== 'archived' && (s.recurrence === 'weekly' || s.date >= today()));
        return (
          <Card key={b.id}>
            <h2 className="display text-2xl">{b.name}</h2>
            {b.address && <p className="mt-1 text-slate-700">{b.address}</p>}
            {mine.length > 0 && <ul className="mt-3 space-y-1 text-sm">{mine.map((s) => <li key={s.id}><b>{s.recurrence === 'weekly' ? WEEKDAYS[Number(s.weekday)] : formatDate(s.date)}</b> {s.startTime} {s.name}</li>)}</ul>}
            <div className="mt-4 flex flex-wrap gap-2">
              {b.address && <a className="btn btn-secondary" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.address)}`} target="_blank" rel="noreferrer">Get directions</a>}
              {b.phone && <a className="btn btn-secondary" href={`tel:${b.phone}`}>Call {b.phone}</a>}
            </div>
          </Card>);
      }}</Listing>
    </Page>
  );
}

export function Ministries() {
  const q = useList('departments', { where: PUBLIC });
  const [term, setTerm] = useState('');
  const rows = q.rows.filter((d) => `${d.name} ${d.description}`.toLowerCase().includes(term.toLowerCase()));
  return (
    <Page title="Ministries and departments" intro="Every ministry is a way to belong and to serve. Find one that fits you.">
      {q.rows.length > 6 && <div className="mb-6 max-w-sm"><label htmlFor="ms" className="mb-1 block text-sm font-medium">Search ministries</label><input id="ms" className="input" value={term} onChange={(e) => setTerm(e.target.value)} /></div>}
      <Listing q={{ ...q, rows }} empty="Ministries will be listed soon.">{(d) => (
        <Link key={d.id} to={`/ministries/${d.id}`} className="card block overflow-hidden !p-0 hover:border-(--primary)">
          {d.imageUrl && <img src={d.imageUrl} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
          <div className="p-5">
            <h2 className="display text-2xl">{d.name}</h2>
            {d.description && <p className="mt-2 line-clamp-3 text-slate-600">{d.description}</p>}
            {d.meetingSchedule && <p className="mt-3 text-sm font-semibold text-(--accent)">{d.meetingSchedule}</p>}
            <span className="mt-3 inline-block text-sm font-semibold text-(--primary) underline underline-offset-4">Learn more</span>
          </div>
        </Link>)}</Listing>
    </Page>
  );
}

export function MinistryDetail() {
  const { id } = useParams();
  const { data: d, isLoading, error } = useDoc('departments', id);
  if (isLoading) return <Loading />;
  if (!d || !d.public) return <Page title="Ministry not found"><ErrorNote error={error} /><Link to="/ministries">Back to ministries</Link></Page>;
  return (
    <Page title={d.name} intro={d.description}>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        {d.imageUrl && <img src={d.imageUrl} alt="" className="max-h-96 w-full rounded-2xl object-cover lg:col-span-2" />}
        <div className="ledger">
          {d.meetingSchedule && <div className="py-4"><h2 className="font-semibold">When we meet</h2><p className="text-slate-700">{d.meetingSchedule}</p></div>}
          {d.leaderName && <div className="py-4"><h2 className="font-semibold">Led by</h2><p className="text-slate-700">{d.leaderName}</p></div>}
          <div className="py-4"><h2 className="font-semibold">How to join</h2><p className="whitespace-pre-line text-slate-700">{d.howToJoin || 'Contact the church office and we will connect you with this ministry.'}</p></div>
        </div>
        <Card className="h-fit"><Link className="btn btn-primary w-full" to="/contact">Contact us about this ministry</Link><Link className="btn btn-secondary mt-2 w-full" to="/ministries">All ministries</Link></Card>
      </div>
    </Page>
  );
}

export function Services() {
  const q = usePublished('services');
  const p = usePublished('serviceAssignments');
  const upcoming = p.rows.filter((r) => r.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <Page title="Service schedule">
      <Listing q={{ ...q, rows: q.rows.filter((s) => s.status !== 'archived' && (s.recurrence === 'weekly' || s.date >= today())) }} empty="Service times will be published soon.">{ServiceCard}</Listing>
      {upcoming.length > 0 && <>
        <h2 className="mb-3 mt-10 text-xl font-bold">Coming programmes</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((r) => (
          <Card key={r.id}><p className="text-sm text-(--accent)">{formatDate(r.date)} · {r.serviceName}</p><h3 className="font-semibold">{r.theme}</h3><p className="text-sm">{r.preacher && `Preacher: ${r.preacher}`}</p></Card>))}</div>
      </>}
    </Page>
  );
}

export function Events({ initial = 'list' }: { initial?: 'list' | 'calendar' }) {
  const q = useUpcomingEvents();
  const all = usePublished('events');
  const [view, setView] = useState<'list' | 'calendar'>(initial);
  const [kind, setKind] = useState('');
  const now = today();
  const kinds = [...new Set(all.rows.map((e) => e.eventType).filter(Boolean))] as string[];
  const past = all.rows.filter((e) => (e.endDate || e.date) < now).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  return (
    <Page title={initial === 'calendar' ? 'Church calendar' : 'Events and programmes'}>
      <Button variant="secondary" className="mb-4" onClick={() => setView(view === 'list' ? 'calendar' : 'list')}>{view === 'list' ? 'Calendar view' : 'List view'}</Button>
      {view === 'list' ? (
        <>
          {kinds.length > 1 && <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Event type">{['', ...kinds].map((k) => <button key={k || 'all'} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-sm ${kind === k ? 'border-(--primary) bg-(--primary) text-white' : 'border-(--line) bg-white'}`}>{k || 'All'}</button>)}</div>}
          <Listing q={{ ...q, rows: q.rows.filter((e) => !kind || e.eventType === kind) }} empty="No upcoming events yet.">{EventCard}</Listing>
          {past.length > 0 && <div className="mt-12 opacity-80"><h2 className="display mb-2 text-2xl">Past events</h2><div className="ledger">{past.map(EventCard)}</div></div>}
        </>
      ) : <Calendar items={all.rows.map((e) => ({ date: e.date, label: e.title, to: `/events/${e.id}` }))} />}
    </Page>
  );
}

export function EventDetail() {
  const { id } = useParams();
  const { data: event, isLoading, error } = useDoc('events', id);
  const [done, setDone] = useState(false);
  if (isLoading) return <Loading />;
  if (!event || !event.published) return <Page title="Event not found"><ErrorNote error={error} /><Link to="/events">Back to events</Link></Page>;
  const fields: Field[] = [
    { name: 'fullName', label: 'Full name', required: true, max: 100 }, { name: 'phone', label: 'Phone', type: 'tel', required: true, max: 30 },
    { name: 'email', label: 'Email', type: 'email', max: 120 }, { name: 'guests', label: 'Guests coming with you', type: 'number' },
  ];
  return (
    <Page title={event.title} intro={`${formatDate(event.date)} ${event.startTime ?? ''} · ${event.venue ?? ''}`}>
      {event.status === 'cancelled' && <p role="status" className="mb-4 rounded-lg bg-red-50 p-3 font-semibold text-red-800">This event has been cancelled.</p>}
      {event.status !== 'cancelled' && (event.endDate || event.date) < today() && <p role="status" className="mb-4 rounded-lg bg-slate-100 p-3 font-semibold text-slate-700">This event has ended.</p>}
      {event.posterUrl && <img src={event.posterUrl} alt={`Poster for ${event.title}`} className="mb-4 max-h-96 rounded-xl" />}
      <p className="mb-4 max-w-3xl whitespace-pre-line">{event.description}</p>
      <div className="flex flex-wrap items-center gap-3">
        {event.venue && <a className="btn btn-secondary" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.venue)}`} target="_blank" rel="noreferrer">Get directions</a>}
        <ShareButtons title={event.title} path={`/events/${event.id}`} />
      </div>
      {event.registrationOpen && event.status !== 'cancelled' && (event.endDate || event.date) >= today() && (
        <Card className="mt-6 max-w-xl">
          <h2 className="mb-3 font-bold">Register</h2>
          {done ? <Success>You are registered. We look forward to seeing you.</Success> : (
            <Form fields={fields} submitLabel="Register" onSubmit={async (v) => {
              await backend.set('eventRegistrations', backend.newId('eventRegistrations'), {
                ...v, guests: Math.min(20, Math.floor(v.guests)), organizationId: event.organizationId, branchId: event.branchId,
                eventId: event.id, eventTitle: event.title, createdAt: backend.now(),
              });
              setDone(true);
            }} />
          )}
        </Card>
      )}
    </Page>
  );
}

export function Announcements() {
  const q = useNews();
  return <Page title="Announcements"><Listing q={q} empty="No announcements at the moment.">{NewsCard}</Listing></Page>;
}

export function Sermons() {
  const q = usePublished('sermons');
  const [term, setTerm] = useState('');
  const rows = [...q.rows].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .filter((r) => `${r.title} ${r.speaker} ${r.scripture}`.toLowerCase().includes(term.toLowerCase()));
  return (
    <Page title="Messages" intro="Teaching from our services. Search by title, preacher or scripture.">
      <div className="mb-6 max-w-sm"><label htmlFor="sq" className="mb-1 block text-sm font-medium">Search messages</label><input id="sq" className="input" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
      <Listing q={{ ...q, rows }} empty={term ? 'No message matches your search.' : 'No messages published yet.'}>{(s) => (
        <Card key={s.id}>
          {s.thumbnailUrl && <img src={s.thumbnailUrl} alt="" loading="lazy" className="mb-3 aspect-video w-full rounded-lg object-cover" />}
          <p className="text-sm font-semibold text-(--accent)">{formatDate(s.date)}</p>
          <h2 className="display text-xl">{s.title}</h2>
          {s.category && <p className="text-xs font-semibold text-(--primary)">{s.category}</p>}
          <p className="text-sm text-slate-600">{[s.speaker, s.scripture].filter(Boolean).join('  ·  ')}</p>
          {s.description && <p className="mt-2 text-sm">{s.description}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {s.mediaUrl && <a className="btn btn-primary" href={s.mediaUrl} target="_blank" rel="noreferrer">Watch or listen</a>}
            <ShareButtons title={s.title} path="/messages" />
          </div>
        </Card>)}</Listing>
    </Page>
  );
}

export function Celebrations() {
  const q = useBirthdays();
  return <Page title="Celebrations" intro="Birthdays in the next seven days, shared with each person's permission."><Listing q={q} empty="No birthdays to announce this week.">{(b) => (
    <Card key={b.id}>{b.photoUrl && <img src={b.photoUrl} alt="" className="mb-2 size-24 rounded-full object-cover" />}
      <h2 className="font-semibold">Happy birthday, {b.name}!</h2><p className="text-sm">{b.days === 0 ? 'Today' : formatDate(addDays(today(), b.days as number)).slice(0, 5)}</p></Card>)}</Listing></Page>;
}

export function Gallery() {
  const q = useList('mediaAssets', { where: [...orgWhere, ['approved', '==', true]] });
  const [at, setAt] = useState<number | null>(null);
  const rows = q.rows;
  const open = at !== null ? rows[at] : null;
  const step = (d: number) => setAt((i) => (i === null ? i : (i + d + rows.length) % rows.length));
  return (
    <Page title="Gallery" intro="Moments from our life together.">
      <Listing q={q} empty="Photographs will appear here once approved.">{(m) => (
        <figure key={m.id}>
          <button type="button" className="block w-full overflow-hidden rounded-2xl" aria-label={`Open ${m.title}`} onClick={() => setAt(rows.findIndex((r) => r.id === m.id))}>
            <img src={m.url} alt={m.title} loading="lazy" className="aspect-video w-full object-cover transition-transform duration-300 hover:scale-[1.03]" />
          </button>
          <figcaption className="mt-1 text-sm">{m.title}</figcaption>
        </figure>)}</Listing>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={open.title} className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4"
          onClick={() => setAt(null)} onKeyDown={(e) => { if (e.key === 'Escape') setAt(null); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); }}>
          <div className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            <img src={open.url} alt={open.title} className="max-h-[78vh] rounded-xl object-contain" />
            <p className="mt-2 text-center text-white">{open.title}</p>
            <div className="mt-2 flex justify-center gap-2">
              <Button variant="secondary" onClick={() => step(-1)}>Previous</Button>
              <Button variant="secondary" autoFocus onClick={() => setAt(null)}>Close</Button>
              <Button variant="secondary" onClick={() => step(1)}>Next</Button>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

export function Contact() {
  const c = useChurch();
  const [sent, setSent] = useState(false);
  const whatsapp = c.whatsapp.replace(/\D/g, '');
  return (
    <Page title="Contact us">
      <Card className="max-w-xl">
        {[c.address, c.phone, c.email].some(Boolean) ? <><p>{c.address}</p>{c.phone && <p><a href={`tel:${c.phone}`}>{c.phone}</a></p>}{c.email && <p><a href={`mailto:${c.email}`}>{c.email}</a></p>}</> : <p>Contact details will be published soon.</p>}
        {whatsapp && <a className="btn btn-primary mt-3" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>}
      </Card>
      <Card className="mt-6 max-w-xl">
        <h2 className="mb-3 font-bold">Send us a message</h2>
        {sent ? <Success>Thank you. Your message has been sent to the church team.</Success> : (
          <Form submitLabel="Send message" fields={[
            { name: 'name', label: 'Your name', required: true, max: 100 }, { name: 'phone', label: 'Phone number', type: 'tel', max: 30 },
            { name: 'email', label: 'Email', type: 'email', max: 120 }, { name: 'message', label: 'Message', type: 'textarea', required: true, max: 2000 },
          ]} onSubmit={async (v) => {
            await emailChurch('New message from the website', { Name: v.name, Phone: v.phone, Email: v.email, Message: v.message }, v.email as string | undefined);
            setSent(true);
          }} />
        )}
      </Card>
    </Page>
  );
}

function PrayerForm() {
  const branches = useList('branches', { where: PUBLIC });
  const [prayed, setPrayed] = useState(false);
  const ready = branches.rows.length > 0;
  const branchField: Field = { name: 'branchId', label: 'Branch', type: 'select', required: true, default: branches.rows.length === 1 ? branches.rows[0].id : '', options: branches.rows.map((b) => [b.id, b.name] as [string, string]) };
  return (
    <>
      <p className="mb-3 text-sm text-slate-600">Only authorised pastoral team members can read your request. It is never shown on this website.</p>
      {prayed ? <Success>Your request has been received. We are praying with you.</Success> : !ready ? <Empty>Prayer requests are not open yet.</Empty> : (
        <Form key={branches.rows.length} submitLabel="Send request" fields={[
          { name: 'name', label: 'Your name (optional)', max: 100 }, { name: 'contact', label: 'Phone or email (optional)', max: 120 }, branchField,
          { name: 'request', label: 'Prayer request', type: 'textarea', required: true, max: 1500 },
        ]} onSubmit={async (v) => {
          await backend.set('prayerRequests', backend.newId('prayerRequests'), { ...v, organizationId: env.orgId, createdAt: backend.now() });
          setPrayed(true);
        }} />
      )}
    </>
  );
}

export function Prayer() {
  return <Page title="How can we pray with you?" intro="Share what is on your heart. You do not need an account."><Card className="max-w-xl"><PrayerForm /></Card></Page>;
}

export function Visit() {
  const church = useChurch();
  const branches = useList('branches', { where: PUBLIC });
  const [done, setDone] = useState(false);
  const branchField: Field = { name: 'branchId', label: 'Branch', type: 'select', required: true, default: branches.rows.length === 1 ? branches.rows[0].id : '', options: branches.rows.map((b) => [b.id, b.name] as [string, string]) };
  const fields: Field[] = [
    { name: 'fullName', label: 'Full name', required: true, max: 100 }, { name: 'phone', label: 'Phone number', type: 'tel', required: true, max: 30 },
    { name: 'email', label: 'Email', type: 'email', max: 120 }, ...(branches.rows.length > 0 ? [branchField] : []),
    { name: 'visitDate', label: 'Visit date', type: 'date', required: true, default: today() },
    { name: 'serviceAttended', label: 'Service attended', max: 100 },
    { name: 'firstTime', label: 'This is my first visit', type: 'checkbox', default: true },
    { name: 'contactMethod', label: 'How should we contact you?', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
    { name: 'consent', label: 'I agree that the church may keep these details and contact me. My details are sent to the church team by email through Web3Forms.', type: 'checkbox', required: true },
  ];
  const ready = branches.rows.length > 0;
  return (
    <Page title="Plan a visit" intro="We would love to welcome you. Tell us a little about yourself.">
      <div className="grid gap-6 lg:grid-cols-2">
        {church.whatToExpect && <Card className="lg:col-span-2"><h2 className="display text-2xl">What to expect</h2><p className="mt-2 max-w-prose whitespace-pre-line text-slate-700">{church.whatToExpect}</p></Card>}
        <Card className="lg:col-span-2">
          <h2 className="display text-2xl">Find us</h2>
          <p className="mt-1 text-slate-700">{church.address || 'Our address will be published soon.'}</p>
          {church.address && <a className="btn btn-secondary mt-3" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(church.address)}`} target="_blank" rel="noreferrer">Get directions</a>}
        </Card>
        <Card>
          <h2 className="mb-3 font-bold">Visitor registration</h2>
          {done ? <Success>Thank you. Your details have been received and the church team has been notified.</Success> : (
            <Form key={branches.rows.length} fields={fields} submitLabel="Send" onSubmit={async (v) => {
              await emailChurch('New visitor: plan a visit', {
                'Full name': v.fullName, Phone: v.phone, Email: v.email, 'Visit date': v.visitDate, 'Service attended': v.serviceAttended,
                'First visit': v.firstTime, 'Preferred contact': v.contactMethod, Branch: branches.rows.find((b) => b.id === v.branchId)?.name,
              }, v.email as string | undefined);
              if (ready) {
                // Also keep the record in the portal. The email has already gone, so a failure here must not hide that.
                await backend.set('visitors', backend.newId('visitors'), {
                  ...v, organizationId: env.orgId, status: 'new', assignedTo: '', source: 'public', nextFollowUp: '', createdAt: backend.now(),
                }).catch(() => undefined);
              }
              setDone(true);
            }} />
          )}
        </Card>
        <Card>
          <h2 className="mb-1 font-bold">Prayer request (optional)</h2>
          <PrayerForm />
        </Card>
      </div>
    </Page>
  );
}

export function Privacy() {
  const c = useChurch();
  return (
    <Page title="Privacy" intro="What this website collects and who sees it.">
      <div className="max-w-prose space-y-6 text-slate-700">
        <section><h2 className="display text-2xl text-(--ink)">Forms on this website</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5">
            <li><b>Plan a visit and Contact us</b> are emailed to the church team through the Web3Forms service. Plan a visit details are also saved in the church's private records so follow-up can be organised.</li>
            <li><b>Prayer requests</b> are saved privately. Only authorised pastoral team members can read them. They are never shown on this website.</li>
            <li><b>Event registrations</b> are saved in the church's private records and can be read by authorised event administrators.</li>
            <li><b>Member accounts</b> need an administrator's approval before anything private can be seen.</li>
          </ul></section>
        <section><h2 className="display text-2xl text-(--ink)">What is made public</h2>
          <p className="mt-2">Only content that administrators have published: services, events, announcements, messages, photographs, and birthdays of people who agreed to share them.</p></section>
        {c.privacyNotice && <section><h2 className="display text-2xl text-(--ink)">Notice from the church</h2><p className="mt-2 whitespace-pre-line">{c.privacyNotice}</p></section>}
        <p>Questions or requests to correct your information: <Link className="font-semibold text-(--primary) underline" to="/contact">contact the church</Link>.</p>
      </div>
    </Page>
  );
}
