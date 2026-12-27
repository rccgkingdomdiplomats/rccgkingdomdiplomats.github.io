/**
 * Firestore Security Rules tests. Needs the emulator (Java 21+):  npm run test:rules
 * These run automatically in GitHub Actions. All data is synthetic.
 */
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ORG = 'org1';
let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-church', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env?.cleanup());

const person = (role: string, extra: object = {}) => ({ organizationId: ORG, email: `${role}@x.test`, displayName: role, status: 'active', role, branchId: 'main', branchIds: ['main'], memberId: '', ...extra });
const b = { organizationId: ORG, branchId: 'main' };
const other = { organizationId: ORG, branchId: 'north' };
const tx = (extra: object = {}) => ({ ...b, date: '2026-01-05', debitAccountId: 'cash', creditAccountId: 'tithe', amountMinor: 5000, description: 'Offering', status: 'draft', createdBy: 'recorder', reversalOf: '', departmentId: '', fund: '', ...extra });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const seed: [string, object][] = [
      ['users/owner', person('owner')], ['users/admin', person('general_admin')], ['users/badmin', person('branch_admin')],
      ['users/alice', person('member', { memberId: 'mAlice' })], ['users/bob', person('member', { memberId: 'mBob' })],
      ['users/media', person('member', { memberId: 'mMedia' })], ['users/pastor', person('pastor')],
      ['users/recorder', person('accountant')], ['users/treasurer', person('treasurer')], ['users/pending', person('visitor', { status: 'pending' })],
      ['users/outsider', person('general_admin', { organizationId: 'org2' })],
      ['branches/main', { organizationId: ORG, public: true, name: 'Main' }],
      ['members/mAlice', { ...b, fullName: 'Alice', publishBirthday: false }], ['members/mBob', { ...b, fullName: 'Bob', publishBirthday: true, publishPhoto: false }],
      ['members/mNorth', { ...other, fullName: 'North' }],
      ['departments/choir', { ...b, name: 'Choir' }], ['departments/media', { ...b, name: 'Media' }],
      ['departmentMemberships/media_mMedia', { ...b, departmentId: 'media', memberId: 'mMedia', status: 'active', role: 'member' }],
      ['departmentMemberships/choir_mAlice', { ...b, departmentId: 'choir', memberId: 'mAlice', status: 'active', role: 'head' }],
      ['threads/t1', { ...b, departmentId: 'choir', authorUid: 'alice', title: 'Hi', body: 'Hi' }],
      ['conversations/c1', { organizationId: ORG, participantUids: ['alice', 'bob'] }],
      ['conversations/c1/messages/m1', { senderUid: 'alice', body: 'secret' }],
      ['pastoralCare/p1', { ...b, notes: 'private' }],
      ['financialAccounts/cash', { organizationId: ORG, type: 'asset' }], ['financialAccounts/tithe', { organizationId: ORG, type: 'income' }],
      ['financialTransactions/draft', tx()], ['financialTransactions/sub', tx({ status: 'submitted' })],
      ['financialTransactions/big', tx({ status: 'submitted', amountMinor: 99_000_000 })], ['financialTransactions/posted', tx({ status: 'posted' })],
      ['announcements/draft', { ...b, audience: 'public', published: false }], ['announcements/live', { ...b, audience: 'public', published: true }],
      ['events/e1', { ...b, published: true, registrationOpen: true }],
      ['checkinCodes/s1_2026-01-05', { ...b, code: 'right', expiresAt: Timestamp.fromDate(new Date(Date.now() + 3600_000)) }],
      ['auditLogs/a1', { organizationId: ORG, actorUid: 'admin' }],
    ];
    for (const [path, data] of seed) await setDoc(doc(db, path), data);
  });
});

const as = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@x.test` }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe('private records', () => {
  it('1. anonymous visitors cannot read members', async () => {
    await assertFails(getDoc(doc(anon(), 'members/mAlice')));
    await assertFails(getDocs(collection(anon(), 'members')));
  });
  it('2. a member cannot read another member', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'members/mAlice')));
    await assertFails(getDoc(doc(as('alice'), 'members/mBob')));
  });
  it('3. a member cannot change their own role or status', async () => {
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { role: 'owner' }));
    await assertFails(updateDoc(doc(as('pending'), 'users/pending'), { status: 'active' }));
  });
  it('registration can only create a pending, unprivileged account', async () => {
    const base = { organizationId: ORG, email: 'eve@x.test', displayName: 'Eve', phone: '', branchId: 'main', createdAt: serverTimestamp() };
    await assertFails(setDoc(doc(as('eve'), 'users/eve'), { ...base, status: 'active', role: 'visitor' }));
    await assertFails(setDoc(doc(as('eve'), 'users/eve'), { ...base, status: 'pending', role: 'owner' }));
    await assertSucceeds(setDoc(doc(as('eve'), 'users/eve'), { ...base, status: 'pending', role: 'visitor' }));
  });
  it('managers cannot appoint owners or touch the owner', async () => {
    await assertSucceeds(updateDoc(doc(as('admin'), 'users/pending'), { status: 'active', role: 'member' }));
    await assertFails(updateDoc(doc(as('admin'), 'users/alice'), { role: 'owner' }));
    await assertFails(updateDoc(doc(as('admin'), 'users/owner'), { status: 'disabled' }));
    await assertFails(updateDoc(doc(as('admin'), 'users/alice'), { role: 'finance_admin' }));
    await assertFails(updateDoc(doc(as('admin'), 'users/alice'), { grants: ['pastoral.view'] }));
  });
  it('4. a branch administrator cannot reach another branch', async () => {
    await assertSucceeds(getDocs(query(collection(as('badmin'), 'members'), where('organizationId', '==', ORG), where('branchId', '==', 'main'))));
    await assertFails(getDoc(doc(as('badmin'), 'members/mNorth')));
    await assertFails(getDocs(query(collection(as('badmin'), 'members'), where('organizationId', '==', ORG))));
  });
  it('another organisation sees nothing', async () => {
    await assertFails(getDoc(doc(as('outsider'), 'members/mAlice')));
  });
  it('5. department members cannot read other departments', async () => {
    await assertSucceeds(getDoc(doc(as('alice'), 'threads/t1')));
    await assertFails(getDoc(doc(as('media'), 'threads/t1')));
  });
  it('6. only participants read a conversation, not even the owner', async () => {
    await assertSucceeds(getDoc(doc(as('bob'), 'conversations/c1/messages/m1')));
    await assertFails(getDoc(doc(as('media'), 'conversations/c1/messages/m1')));
    await assertFails(getDoc(doc(as('owner'), 'conversations/c1/messages/m1')));
  });
  it('7. pastoral notes are restricted', async () => {
    await assertSucceeds(getDoc(doc(as('pastor'), 'pastoralCare/p1')));
    await assertFails(getDoc(doc(as('admin'), 'pastoralCare/p1')));
    await assertFails(getDoc(doc(as('badmin'), 'pastoralCare/p1')));
  });
  it('8. non-finance users cannot read finance', async () => {
    await assertFails(getDoc(doc(as('admin'), 'financialTransactions/posted')));
    await assertFails(getDoc(doc(as('alice'), 'financialTransactions/posted')));
    await assertSucceeds(getDoc(doc(as('treasurer'), 'financialTransactions/posted')));
  });
  it('audit entries cannot be changed', async () => {
    await assertFails(updateDoc(doc(as('owner'), 'auditLogs/a1'), { actorUid: 'x' }));
    await assertFails(deleteDoc(doc(as('owner'), 'auditLogs/a1')));
  });
});

describe('publication', () => {
  it('9. members cannot publish content', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'announcements/draft'), { published: true }));
    await assertFails(setDoc(doc(as('bob'), 'birthdayPublications/mBob'), { ...b, name: 'Bob', month: 1, day: 1, photoUrl: '' }));
  });
  it('a birthday needs the member’s consent', async () => {
    await assertFails(setDoc(doc(as('admin'), 'birthdayPublications/mAlice'), { ...b, name: 'Alice', month: 1, day: 1, photoUrl: '' }));
    await assertSucceeds(setDoc(doc(as('admin'), 'birthdayPublications/mBob'), { ...b, name: 'Bob', month: 1, day: 1, photoUrl: '' }));
    await assertFails(setDoc(doc(as('admin'), 'birthdayPublications/mBob'), { ...b, name: 'Bob', month: 1, day: 1, photoUrl: 'https://x.test/p.jpg' }));
  });
  it('10. the public reads published content only', async () => {
    await assertSucceeds(getDoc(doc(anon(), 'announcements/live')));
    await assertFails(getDoc(doc(anon(), 'announcements/draft')));
    await assertSucceeds(getDocs(query(collection(anon(), 'announcements'), where('organizationId', '==', ORG), where('published', '==', true), where('audience', '==', 'public'))));
  });
});

describe('public forms', () => {
  const visitor = { ...b, fullName: 'New Visitor', phone: '080', email: '', visitDate: '2026-01-05', serviceAttended: '', firstTime: true, contactMethod: '', consent: true, status: 'new', assignedTo: '', source: 'public', nextFollowUp: '' };
  it('accepts a valid visitor and refuses extra or privileged fields', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'visitors/v1'), { ...visitor, createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(anon(), 'visitors/v2'), { ...visitor, createdAt: serverTimestamp(), status: 'contacted' }));
    await assertFails(setDoc(doc(anon(), 'visitors/v3'), { ...visitor, createdAt: serverTimestamp(), role: 'owner' }));
    await assertFails(getDoc(doc(anon(), 'visitors/v1')));
  });
  it('accepts event registration only for an open event', async () => {
    const reg = { ...b, eventId: 'e1', eventTitle: 'E', fullName: 'Guest', phone: '080', email: '', guests: 1 };
    await assertSucceeds(setDoc(doc(anon(), 'eventRegistrations/r1'), { ...reg, createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(anon(), 'eventRegistrations/r2'), { ...reg, guests: 500, createdAt: serverTimestamp() }));
  });
});

describe('attendance', () => {
  const record = { ...b, serviceId: 's1', date: '2026-01-05', personType: 'member', personId: 'mBob', method: 'qr', status: 'present', recordedBy: 'bob' };
  const id = 'attendance/s1_2026-01-05_mBob';
  it('self check-in needs the current code, for yourself, once', async () => {
    await assertFails(setDoc(doc(as('bob'), id), { ...record, code: 'wrong' }));
    await assertFails(setDoc(doc(as('alice'), id), { ...record, recordedBy: 'alice', code: 'right' }));
    await assertSucceeds(setDoc(doc(as('bob'), id), { ...record, code: 'right' }));
    await assertFails(setDoc(doc(as('bob'), id), { ...record, code: 'right' }));
  });
});

describe('finance controls', () => {
  const approve = (uid: string) => ({ status: 'posted', approvedBy: uid, postedAt: serverTimestamp() });
  it('cannot create an entry already posted', async () => {
    await assertFails(setDoc(doc(as('recorder'), 'financialTransactions/x'), tx({ status: 'posted' })));
    await assertSucceeds(setDoc(doc(as('recorder'), 'financialTransactions/y'), tx()));
  });
  it('needs a second person to approve', async () => {
    await assertFails(updateDoc(doc(as('recorder'), 'financialTransactions/sub'), approve('recorder')));
    await assertSucceeds(updateDoc(doc(as('treasurer'), 'financialTransactions/sub'), approve('treasurer')));
  });
  it('cannot change the amount while approving', async () => {
    await assertFails(updateDoc(doc(as('treasurer'), 'financialTransactions/sub'), { ...approve('treasurer'), amountMinor: 1 }));
  });
  it('needs higher authority above the limit', async () => {
    await assertFails(updateDoc(doc(as('treasurer'), 'financialTransactions/big'), approve('treasurer')));
    await assertSucceeds(updateDoc(doc(as('owner'), 'financialTransactions/big'), approve('owner')));
  });
  it('never edits or deletes posted entries', async () => {
    await assertFails(updateDoc(doc(as('owner'), 'financialTransactions/posted'), { amountMinor: 1 }));
    await assertFails(deleteDoc(doc(as('owner'), 'financialTransactions/posted')));
  });
  it('reverses a posted entry exactly once, with mirrored values', async () => {
    const reversal = tx({ debitAccountId: 'tithe', creditAccountId: 'cash', reversalOf: 'posted' });
    await assertFails(setDoc(doc(as('recorder'), 'financialTransactions/posted_rev'), { ...reversal, amountMinor: 1 }));
    await assertFails(setDoc(doc(as('recorder'), 'financialTransactions/other'), reversal));
    await assertSucceeds(setDoc(doc(as('recorder'), 'financialTransactions/posted_rev'), reversal));
  });
});

describe('registration details', () => {
  const newbie = () => env.authenticatedContext('newbie', { email: 'newbie@x.test' }).firestore();
  const application = (a: unknown) => ({ organizationId: ORG, email: 'newbie@x.test', displayName: 'New Person', phone: '', branchId: 'main', status: 'pending', role: 'visitor', createdAt: serverTimestamp(), application: a });
  it('lets a registrant include personal details, but only the allowed short text fields', async () => {
    await assertSucceeds(setDoc(doc(newbie(), 'users/newbie'), application({ dob: '1990-01-01', address: '1 Church Road', emergencyContact: 'Ade 0803' })));
    await assertFails(setDoc(doc(newbie(), 'users/newbie'), application({ dob: '1990-01-01', role: 'owner' })));
    await assertFails(setDoc(doc(newbie(), 'users/newbie'), application({ address: 'x'.repeat(301) })));
    await assertFails(setDoc(doc(newbie(), 'users/newbie'), application('not a map')));
  });
  it('lets a pending applicant edit their details, but not an approved member', async () => {
    await assertSucceeds(updateDoc(doc(as('pending'), 'users/pending'), { application: { address: 'New address' } }));
    await assertFails(updateDoc(doc(as('alice'), 'users/alice'), { application: { address: 'New address' } }));
    await assertFails(updateDoc(doc(as('pending'), 'users/pending'), { status: 'active' }));
  });
  it('lets an administrator read the details but not an outsider', async () => {
    await assertSucceeds(getDoc(doc(as('admin'), 'users/pending')));
    await assertFails(getDoc(doc(as('outsider'), 'users/pending')));
  });
});

describe('deleting records', () => {
  const seed = (path: string, data: object) => env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), path), data));
  it('lets an administrator delete a pending application, never an active account', async () => {
    await assertSucceeds(deleteDoc(doc(as('admin'), 'users/pending')));
    await assertFails(deleteDoc(doc(as('admin'), 'users/alice')));
    await assertFails(deleteDoc(doc(as('alice'), 'users/pending')));
  });
  it('limits deleting visitors to roles with the delete permission', async () => {
    await seed('visitors/v1', { ...b, fullName: 'V', assignedTo: '' });
    await assertFails(deleteDoc(doc(as('badmin'), 'visitors/v1')));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'visitors/v1')));
  });
  it('deletes a member only when no login is attached', async () => {
    await seed('members/linked', { ...b, fullName: 'Linked', userId: 'alice' });
    await assertFails(deleteDoc(doc(as('admin'), 'members/linked')));
    await assertFails(deleteDoc(doc(as('badmin'), 'members/mBob')));
    await assertSucceeds(deleteDoc(doc(as('admin'), 'members/mBob')));
  });
  it('lets pastoral roles clear confidential records and keeps others out', async () => {
    await seed('prayerRequests/pr1', { ...b, request: 'Please pray' });
    await assertFails(deleteDoc(doc(as('badmin'), 'prayerRequests/pr1')));
    await assertSucceeds(deleteDoc(doc(as('pastor'), 'prayerRequests/pr1')));
    await assertFails(deleteDoc(doc(as('admin'), 'pastoralCare/p1')));
    await assertSucceeds(deleteDoc(doc(as('pastor'), 'pastoralCare/p1')));
  });
});
