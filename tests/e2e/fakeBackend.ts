/**
 * In-memory stand-in for Firebase, used only by `npm run test:e2e` (vite --mode e2e).
 * It does NOT enforce security rules. All data below is invented demonstration data.
 */
import type { AuthUser, Backend, ListOptions, Row, Where } from '@/services/types';

const org = 'kingdom-diplomats';
const b = { organizationId: org, branchId: 'main' };
const art = (label: string, colour: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450'><rect width='800' height='450' fill='${colour}'/><text x='400' y='235' font-size='48' fill='white' text-anchor='middle' font-family='sans-serif'>${label}</text></svg>`)}`;
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
const db: Record<string, Record<string, any>> = {
  users: {
    owner: { ...b, displayName: 'Demo Owner', email: 'owner@example.test', role: 'owner', status: 'active', branchIds: [], memberId: 'm1' },
    member: { ...b, displayName: 'Demo Member', email: 'member@example.test', role: 'member', status: 'active', branchIds: ['main'], memberId: 'm2' },
    newbie: { ...b, displayName: 'Demo Applicant', email: 'new@example.test', role: 'visitor', status: 'pending', application: { address: '12 Test Street', dob: '1990-05-04', emergencyContact: 'Ade 08030000000' } },
  },
  organizations: { [org]: { organizationId: org, name: 'Demo Church' } },
  publicSite: { [org]: { organizationId: org, name: 'Demo Church' } },
  branches: { main: { organizationId: org, name: 'Main Branch', public: true, address: 'Demo address' } },
  members: {
    m1: { ...b, fullName: 'Demo Owner', memberNumber: 'KD-000001', status: 'active', category: 'member', userId: 'owner', dob: '1990-12-20', publishBirthday: true },
    m2: { ...b, fullName: 'Demo Member', memberNumber: 'KD-000002', status: 'active', category: 'worker', userId: 'member', phone: '0800 000 0000' },
  },
  departments: { d1: { ...b, name: 'Media (demo)', description: 'Demonstration department', public: true, status: 'active' } },
  departmentMemberships: { d1_m2: { ...b, departmentId: 'd1', memberId: 'm2', userId: 'member', memberName: 'Demo Member', role: 'head', status: 'active', joinedAt: day } },
  services: { s1: { ...b, name: 'Sunday Service (demo)', recurrence: 'weekly', weekday: '0', startTime: '08:00', published: true, status: 'active' } },
  events: { e1: { ...b, title: 'Demo Convention', date: day, venue: 'Main hall', published: true, registrationOpen: true, status: 'active', posterUrl: art('Demo Convention', '#3a2a93') } },
  serviceAssignments: { p1: { ...b, serviceId: 's1', serviceName: 'Sunday Service', date: day, theme: 'Demo Sunday theme', preacher: 'Demo Preacher', published: true, flyerUrl: art('Sunday programme', '#5846bf') } },
  mediaAssets: {
    m1: { ...b, title: 'Demo worship photo', url: art('Worship', '#2d2562'), approved: true, homepage: true, createdAt: { seconds: 2 } },
    m2: { ...b, title: 'Demo fellowship photo', url: art('Fellowship', '#82620f'), approved: true, homepage: true, createdAt: { seconds: 1 } },
  },
  announcements: { a1: { ...b, title: 'Demo announcement', body: 'This is demonstration text.', audience: 'public', published: true, publishDate: day } },
  visitors: { v1: { ...b, fullName: 'Demo Visitor', phone: '0800 111 1111', visitDate: day, status: 'new', assignedTo: '', consent: true, createdAt: new Date() } },
  financialAccounts: {
    cash: { organizationId: org, code: '1000', name: 'Cash', type: 'asset', active: true },
    tithe: { organizationId: org, code: '4000', name: 'Tithes', type: 'income', active: true },
  },
  financialTransactions: { t1: { ...b, date: day, debitAccountId: 'cash', creditAccountId: 'tithe', amountMinor: 2500000, description: 'Demo tithe', status: 'posted', createdBy: 'someone', reversalOf: '' } },
};

const uid = () => localStorage.getItem('fake-user');
let notifyAuth: (u: AuthUser | null) => void = () => undefined;
const current = () => (uid() ? { uid: uid()!, email: `${uid()}@example.test`, emailVerified: true } : null);
const table = (col: string) => (db[col] ??= {});
const match = (row: Row, where: Where[] = []) => where.every(([f, op, v]) => (op === '==' ? row[f] === v : (row[f] ?? []).includes(v)));
const list = (col: string, o: ListOptions = {}) => {
  let rows = Object.entries(table(col)).map(([id, data]) => ({ ...data, id }) as Row).filter((r) => match(r, o.where));
  if (o.orderBy) {
    const [f, dir] = o.orderBy;
    rows = rows.sort((x, y) => (x[f] > y[f] ? 1 : -1) * (dir === 'asc' ? 1 : -1));
  }
  return rows.slice(0, o.limit);
};

export const backend: Backend = {
  configured: true,
  onAuth: (cb) => { notifyAuth = cb; cb(current()); return () => undefined; },
  signIn: async (email) => { localStorage.setItem('fake-user', email.split('@')[0]); notifyAuth(current()); },
  signInWithGoogle: async () => { localStorage.setItem('fake-user', 'member'); notifyAuth(current()); },
  signUp: async (email) => { localStorage.setItem('fake-user', email.split('@')[0]); const u = current()!; notifyAuth(u); return u; },
  signOut: async () => { localStorage.removeItem('fake-user'); notifyAuth(null); },
  resetPassword: async () => undefined,
  get: async (col, id) => (table(col)[id] ? { ...table(col)[id], id } : null),
  list: async (col, o) => ({ rows: list(col, o), cursor: undefined }),
  listen: (col, o, cb) => { cb(list(col, o)); return () => undefined; },
  count: async (col, where) => list(col, { where }).length,
  newId: () => Math.random().toString(36).slice(2, 12),
  set: async (col, id, data, merge) => { table(col)[id] = merge ? { ...table(col)[id], ...data } : { ...data }; },
  update: async (col, id, data) => { Object.assign(table(col)[id], data); },
  remove: async (col, id) => { delete table(col)[id]; },
  now: () => new Date(),
  timestamp: (d) => d,
};
(window as any).__db = db;
