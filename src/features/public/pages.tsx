import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useChurch } from '@/app/auth';
import { backend } from '@/services/backend';
import { orgWhere, useDoc, useList } from '@/services/data';
import { env } from '@/config/env';
import type { Row, Where } from '@/services/types';
import { addDays, formatDate, today, WEEKDAYS } from '@/utils/format';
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
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {intro && <p className="mt-2 max-w-2xl text-slate-600">{intro}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Listing({ q, empty, children }: { q: { isLoading: boolean; error: unknown; rows: Row[] }; empty: string; children: (row: Row) => ReactNode }) {
  if (!backend.configured) return <Empty>{empty}</Empty>;
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorNote error={q.error} />;
  return q.rows.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{q.rows.map(children)}</div> : <Empty>{empty}</Empty>;
}

const EventCard = (e: Row) => (
  <Card key={e.id}>
    {e.posterUrl && <img src={e.posterUrl} alt="" className="mb-3 aspect-video w-full rounded-lg object-cover" />}
    <p className="text-sm font-medium text-(--accent)">{formatDate(e.date)} {e.startTime}</p>
    <h3 className="font-semibold"><Link to={`/events/${e.id}`}>{e.title}</Link></h3>
    <p className="text-sm text-slate-600">{e.venue}</p>
    {e.status === 'cancelled' && <p className="text-sm font-semibold text-red-700">Cancelled</p>}
  </Card>
);
const NewsCard = (a: Row) => (
  <Card key={a.id}>
    <p className="text-sm text-slate-500">{formatDate(a.publishDate)}</p>
    <h3 className="font-semibold">{a.title}</h3>
    <p className="my-2 whitespace-pre-line text-sm text-slate-700">{a.body}</p>
    <ShareButtons title={a.title} path="/announcements" />
  </Card>
);
const ServiceCard = (s: Row) => (
  <Card key={s.id}>
    <p className="text-sm font-medium text-(--accent)">{s.recurrence === 'weekly' ? `Every ${WEEKDAYS[Number(s.weekday)] ?? ''}` : formatDate(s.date)}</p>
    <h3 className="font-semibold">{s.name}</h3>
    <p className="text-sm text-slate-600">{[s.startTime, s.endTime].filter(Boolean).join(' – ')} · {s.venue}</p>
    <p className="mt-2 text-sm">{s.description}</p>
  </Card>
);

const Heading = ({ children, to }: { children: ReactNode; to: string }) => (
  <div className="mb-3 mt-10 flex items-baseline justify-between"><h2 className="text-xl font-bold">{children}</h2><Link className="text-sm text-(--primary)" to={to}>See all</Link></div>
);

export function Home() {
  const church = useChurch();
  const events = useUpcomingEvents();
  const news = useNews();
  const services = usePublished('services');
  const sermons = usePublished('sermons');
  const birthdays = useBirthdays();
  const branches = useList('branches', { where: PUBLIC });
  const latest = [...sermons.rows].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))[0];
  const programme = useList('serviceAssignments', { where: PUBLISHED });
  const nextProgramme = programme.rows.filter((p) => p.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <>
      <section className="hero px-4 py-20 text-center text-white" style={church.heroImageUrl ? { backgroundImage: `linear-gradient(rgb(15 23 42 / .7), rgb(15 23 42 / .7)), url(${JSON.stringify(church.heroImageUrl)})` } : undefined}>
        <p className="text-sm uppercase tracking-widest opacity-80">{church.tagline}</p>
        <h1 className="mx-auto mt-2 max-w-3xl text-4xl font-bold sm:text-5xl">{church.name}</h1>
        <p className="mx-auto mt-4 max-w-xl text-lg opacity-90">{church.welcome}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link className="btn bg-white text-slate-900" to="/visit">I am visiting</Link>
          <Link className="btn border border-white/60 text-white" to="/services">Service times</Link>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4">
        {(church.vision || church.mission) && (
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {church.vision && <Card><h2 className="font-bold">Our vision</h2><p className="mt-1 text-slate-700">{church.vision}</p></Card>}
            {church.mission && <Card><h2 className="font-bold">Our mission</h2><p className="mt-1 text-slate-700">{church.mission}</p></Card>}
          </div>
        )}
        {nextProgramme && (
          <Card className="mt-10">
            <p className="text-sm font-medium text-(--accent)">Next programme · {formatDate(nextProgramme.date)}</p>
            <h2 className="text-xl font-bold">{nextProgramme.theme || nextProgramme.serviceName}</h2>
            {nextProgramme.preacher && <p>Preacher: {nextProgramme.preacher}</p>}
            {nextProgramme.coordinator && <p>Service leader: {nextProgramme.coordinator}</p>}
          </Card>
        )}
        <Heading to="/announcements">Announcements</Heading>
        <Listing q={{ ...news, rows: news.rows.slice(0, 3) }} empty="No announcements at the moment.">{NewsCard}</Listing>
        <Heading to="/services">Weekly services</Heading>
        <Listing q={{ ...services, rows: services.rows.filter((s) => s.recurrence === 'weekly' && s.status !== 'archived') }} empty="Service times will be published soon.">{ServiceCard}</Listing>
        <Heading to="/events">Upcoming events</Heading>
        <Listing q={{ ...events, rows: events.rows.slice(0, 3) }} empty="No upcoming events yet.">{EventCard}</Listing>
        {birthdays.rows.length > 0 && (<>
          <Heading to="/celebrations">Celebrations</Heading>
          <p>Happy birthday to {birthdays.rows.map((b) => b.name).join(', ')}.</p>
        </>)}
        {latest && (<>
          <Heading to="/messages">Latest message</Heading>
          <Card><h3 className="font-semibold">{latest.title}</h3><p className="text-sm">{latest.speaker}</p>
            {latest.mediaUrl && <a className="text-(--primary)" href={latest.mediaUrl} target="_blank" rel="noreferrer">Watch or listen</a>}</Card>
        </>)}
        {branches.rows.length > 0 && (<>
          <Heading to="/branches">Where we meet</Heading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{branches.rows.map((b) => <Card key={b.id}><h3 className="font-semibold">{b.name}</h3><p className="text-sm">{b.address}</p></Card>)}</div>
        </>)}
      </div>
    </>
  );
}

export function About() {
  const c = useChurch();
  const sections = [['About us', c.about], ['Vision', c.vision], ['Mission', c.mission], ['Leadership', c.leadership]].filter(([, t]) => t);
  return (
    <Page title={`About ${c.name}`}>
      {sections.length ? sections.map(([h, t]) => <section key={h} className="mb-6 max-w-3xl"><h2 className="text-xl font-bold">{h}</h2><p className="mt-1 whitespace-pre-line text-slate-700">{t}</p></section>)
        : <Empty>Information about our church will be published soon.</Empty>}
    </Page>
  );
}

export function Branches() {
  const q = useList('branches', { where: PUBLIC });
  return <Page title="Our branches"><Listing q={q} empty="Branch details will be published soon.">{(b) => (
    <Card key={b.id}><h2 className="font-semibold">{b.name}</h2><p className="text-sm">{b.address}</p><p className="text-sm">{b.phone}</p></Card>)}</Listing></Page>;
}

export function Ministries() {
  const q = useList('departments', { where: PUBLIC });
  return <Page title="Departments and ministries"><Listing q={q} empty="Departments will be listed soon.">{(d) => (
    <Card key={d.id}><h2 className="font-semibold">{d.name}</h2><p className="text-sm text-slate-600">{d.description}</p><p className="mt-1 text-sm">{d.meetingSchedule}</p></Card>)}</Listing></Page>;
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

export function Events() {
  const q = useUpcomingEvents();
  const all = usePublished('events');
  const [view, setView] = useState<'list' | 'calendar'>('list');
  return (
    <Page title="Events and programmes">
      <Button variant="secondary" className="mb-4" onClick={() => setView(view === 'list' ? 'calendar' : 'list')}>{view === 'list' ? 'Calendar view' : 'List view'}</Button>
      {view === 'list' ? <Listing q={q} empty="No upcoming events yet.">{EventCard}</Listing>
        : <Calendar items={all.rows.map((e) => ({ date: e.date, label: e.title, to: `/events/${e.id}` }))} />}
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
      {event.posterUrl && <img src={event.posterUrl} alt="" className="mb-4 max-h-96 rounded-xl" />}
      <p className="mb-4 max-w-3xl whitespace-pre-line">{event.description}</p>
      <ShareButtons title={event.title} path={`/events/${event.id}`} />
      {event.registrationOpen && event.status !== 'cancelled' && (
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
  return <Page title="Messages"><Listing q={{ ...q, rows: [...q.rows].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')) }} empty="No messages published yet.">{(s) => (
    <Card key={s.id}>
      {s.thumbnailUrl && <img src={s.thumbnailUrl} alt="" className="mb-2 aspect-video w-full rounded-lg object-cover" />}
      <p className="text-sm text-slate-500">{formatDate(s.date)}</p><h2 className="font-semibold">{s.title}</h2><p className="text-sm">{s.speaker} {s.scripture && `· ${s.scripture}`}</p>
      {s.mediaUrl && <a className="text-sm text-(--primary)" href={s.mediaUrl} target="_blank" rel="noreferrer">Watch or listen</a>}
    </Card>)}</Listing></Page>;
}

export function Celebrations() {
  const q = useBirthdays();
  return <Page title="Celebrations" intro="Birthdays in the next seven days, shared with each person's permission."><Listing q={q} empty="No birthdays to announce this week.">{(b) => (
    <Card key={b.id}>{b.photoUrl && <img src={b.photoUrl} alt="" className="mb-2 size-24 rounded-full object-cover" />}
      <h2 className="font-semibold">Happy birthday, {b.name}!</h2><p className="text-sm">{b.days === 0 ? 'Today' : formatDate(addDays(today(), b.days as number)).slice(0, 5)}</p></Card>)}</Listing></Page>;
}

export function Gallery() {
  const q = useList('mediaAssets', { where: [...orgWhere, ['approved', '==', true]] });
  return <Page title="Gallery"><Listing q={q} empty="Photographs will appear here once approved.">{(m) => (
    <figure key={m.id}><img src={m.url} alt={m.title} loading="lazy" className="aspect-video w-full rounded-xl object-cover" /><figcaption className="mt-1 text-sm">{m.title}</figcaption></figure>)}</Listing></Page>;
}

export function Contact() {
  const c = useChurch();
  const whatsapp = c.whatsapp.replace(/\D/g, '');
  return (
    <Page title="Contact us">
      <Card className="max-w-xl">
        {[c.address, c.phone, c.email].some(Boolean) ? <><p>{c.address}</p>{c.phone && <p><a href={`tel:${c.phone}`}>{c.phone}</a></p>}{c.email && <p><a href={`mailto:${c.email}`}>{c.email}</a></p>}</> : <p>Contact details will be published soon.</p>}
        {whatsapp && <a className="btn btn-primary mt-3" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>}
      </Card>
    </Page>
  );
}

export function Visit() {
  const branches = useList('branches', { where: PUBLIC });
  const [done, setDone] = useState(false);
  const [prayed, setPrayed] = useState(false);
  const branchField: Field = { name: 'branchId', label: 'Branch', type: 'select', required: true, default: branches.rows.length === 1 ? branches.rows[0].id : '', options: branches.rows.map((b) => [b.id, b.name] as [string, string]) };
  const fields: Field[] = [
    { name: 'fullName', label: 'Full name', required: true, max: 100 }, { name: 'phone', label: 'Phone number', type: 'tel', required: true, max: 30 },
    { name: 'email', label: 'Email', type: 'email', max: 120 }, branchField,
    { name: 'visitDate', label: 'Visit date', type: 'date', required: true, default: today() },
    { name: 'serviceAttended', label: 'Service attended', max: 100 },
    { name: 'firstTime', label: 'This is my first visit', type: 'checkbox', default: true },
    { name: 'contactMethod', label: 'How should we contact you?', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
    { name: 'consent', label: 'I agree that the church may keep these details and contact me.', type: 'checkbox', required: true },
  ];
  const ready = branches.rows.length > 0;
  return (
    <Page title="Plan a visit" intro="We would love to welcome you. Tell us a little about yourself.">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-bold">Visitor registration</h2>
          {done ? <Success>Thank you. Your details have been received.</Success> : !ready ? <Empty>Online registration is not open yet.</Empty> : (
            <Form key={branches.rows.length} fields={fields} submitLabel="Send" onSubmit={async (v) => {
              await backend.set('visitors', backend.newId('visitors'), {
                ...v, organizationId: env.orgId, status: 'new', assignedTo: '', source: 'public', nextFollowUp: '', createdAt: backend.now(),
              });
              setDone(true);
            }} />
          )}
        </Card>
        <Card>
          <h2 className="mb-1 font-bold">Prayer request (optional)</h2>
          <p className="mb-3 text-sm text-slate-600">Only the pastoral team can read this.</p>
          {prayed ? <Success>Your request has been received. We are praying with you.</Success> : !ready ? <Empty>Not open yet.</Empty> : (
            <Form key={branches.rows.length} submitLabel="Send request" fields={[
              { name: 'name', label: 'Your name', max: 100 }, { name: 'contact', label: 'Phone or email', max: 120 }, branchField,
              { name: 'request', label: 'Prayer request', type: 'textarea', required: true, max: 1500 },
            ]} onSubmit={async (v) => {
              const id = backend.newId('prayerRequests');
              await backend.set('prayerRequests', id, { ...v, organizationId: env.orgId, createdAt: backend.now() });
              setPrayed(true);
            }} />
          )}
        </Card>
      </div>
    </Page>
  );
}
