import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { notify, useList } from '@/services/data';
import { Button } from '@/components/ui';
import type { ResourceConfig } from '@/components/Resource';
import type { Field } from '@/components/Form';
import type { Row } from '@/services/types';
import { WEEKDAYS } from '@/utils/format';

export const CATEGORIES = ['first_time_visitor', 'returning_visitor', 'new_convert', 'baptism_candidate', 'baptized_member', 'member', 'worker_in_training', 'worker', 'department_member', 'minister', 'pastor', 'other'];
export const VISITOR_STATUSES = ['new', 'awaiting_assignment', 'assigned', 'contact_attempted', 'contacted', 'follow_up_scheduled', 'interested', 'new_convert', 'referred_to_department', 'converted_to_member', 'closed'];
export const TASK_STATUSES = ['not_started', 'in_progress', 'awaiting_review', 'completed', 'cancelled'];
const publish: Field = { name: 'published', label: 'Publish (visible on the public website)', type: 'checkbox' };

export const memberNumber = () => `KD-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(36).padStart(2, '0')).join('').toUpperCase().slice(0, 6)}`;

export function useConfigs() {
  const { scope, profile, can } = useSession();
  const services = useList('services', { where: scope, enabled: !!profile });
  const departments = useList('departments', { where: scope, enabled: !!profile });
  const members = useList('members', { where: scope, enabled: can('members.view') });
  const people = members.rows.filter((m) => m.userId).map((m) => [m.userId, m.fullName] as [string, string]);
  const deptOptions = departments.rows.map((d) => [d.id, d.name] as [string, string]);
  const serviceName = (id: string) => services.rows.find((s) => s.id === id)?.name ?? '';

  const memberFields: Field[] = [
    { name: 'memberNumber', label: 'Member number', help: 'Leave empty to generate one.' },
    { name: 'fullName', label: 'Full name', required: true, max: 120 }, { name: 'preferredName', label: 'Preferred name' },
    { name: 'dob', label: 'Date of birth', type: 'date' }, { name: 'gender', label: 'Gender', type: 'select', options: ['female', 'male'] },
    { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' },
    { name: 'address', label: 'Home address' },
    { name: 'category', label: 'Membership category', type: 'select', options: CATEGORIES, default: 'member' },
    { name: 'status', label: 'Status', type: 'select', options: can('members.archive') ? ['active', 'inactive', 'archived'] : ['active', 'inactive'], default: 'active' },
    { name: 'dateJoined', label: 'Date joined', type: 'date' },
    { name: 'baptismStatus', label: 'Baptism', type: 'select', options: ['not_baptized', 'candidate', 'baptized'] },
    { name: 'baptismDate', label: 'Baptism date', type: 'date' },
    { name: 'emergencyContact', label: 'Emergency contact' },
    { name: 'photoUrl', label: 'Photograph', type: 'image', help: 'Uploaded photos are reachable by anyone who has the link.' },
    { name: 'contactPreference', label: 'Preferred contact', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
    { name: 'publishBirthday', label: 'Member agrees to a public birthday greeting', type: 'checkbox' },
    { name: 'publishPhoto', label: 'Member agrees to their photo appearing publicly', type: 'checkbox' },
  ];

  const configs = {
    members: {
      collection: 'members', title: 'Members', singular: 'member', fields: memberFields,
      columns: ['memberNumber', 'fullName', 'phone', 'category', 'status'],
      create: 'members.create', edit: 'members.update', remove: 'records.delete', exportPermission: 'members.export',
      removeWarning: 'Archive the member instead if you may need their history. Members with a login account cannot be deleted: remove or reassign the account first.', orderBy: ['fullName', 'asc'],
      transform: (v) => ({ ...v, memberNumber: v.memberNumber || memberNumber(), userId: v.userId ?? '' }),
      afterSave: async (id, v) => {
        if (!v.publishBirthday && can('communications.publish')) await backend.remove('birthdayPublications', id).catch(() => undefined);
      },
    },
    visitors: {
      collection: 'visitors', title: 'Visitors and follow-up', singular: 'visitor',
      fields: [
        { name: 'fullName', label: 'Full name', required: true, max: 100 }, { name: 'phone', label: 'Phone', type: 'tel', max: 30 },
        { name: 'email', label: 'Email', type: 'email' }, { name: 'visitDate', label: 'Visit date', type: 'date', required: true },
        { name: 'serviceAttended', label: 'Service attended' }, { name: 'firstTime', label: 'First visit', type: 'checkbox' },
        { name: 'contactMethod', label: 'Preferred contact', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
        { name: 'consent', label: 'Consents to follow-up', type: 'checkbox' },
        { name: 'status', label: 'Follow-up status', type: 'select', options: VISITOR_STATUSES, default: 'new' },
        { name: 'assignedTo', label: 'Assigned to', type: 'select', options: people },
        { name: 'nextFollowUp', label: 'Next follow-up', type: 'date' },
      ],
      columns: ['fullName', 'phone', 'visitDate', 'status', 'assignedTo', 'nextFollowUp'],
      create: 'visitors.create', edit: 'visitors.follow_up', remove: 'records.delete', exportPermission: 'visitors.export',
      removeWarning: 'Its follow-up notes are deleted too.',
      afterRemove: async (row) => { const notes = await backend.list('followUps', { where: [['organizationId', '==', row.organizationId], ['branchId', '==', row.branchId], ['subjectId', '==', row.id]] }); await Promise.all(notes.rows.map((n) => backend.remove('followUps', n.id))); }, orderBy: ['createdAt', 'desc'],
      defaults: { source: 'staff', assignedTo: '', nextFollowUp: '' },
      render: { assignedTo: (r) => people.find(([u]) => u === r.assignedTo)?.[1] ?? '—' },
      afterSave: async (_id, v, old) => {
        if (v.assignedTo && v.assignedTo !== old?.assignedTo) await notify(profile!, v.assignedTo, 'Visitor assigned to you', 'Open My follow-ups to see the details.', '/portal/followups');
      },
    },
    services: {
      collection: 'services', title: 'Services', singular: 'service', description: 'Weekly and one-time services shown on the public website.',
      fields: [
        { name: 'name', label: 'Service name', required: true }, { name: 'serviceType', label: 'Type', type: 'select', options: ['sunday', 'midweek', 'vigil', 'prayer', 'special', 'other'] },
        { name: 'recurrence', label: 'Repeats', type: 'select', options: [['weekly', 'Every week'], ['once', 'One time']], required: true, default: 'weekly' },
        { name: 'weekday', label: 'Day (weekly)', type: 'select', options: WEEKDAYS.map((d, i) => [String(i), d] as [string, string]) },
        { name: 'date', label: 'Date (one time)', type: 'date' },
        { name: 'startTime', label: 'Start', type: 'time', required: true }, { name: 'endTime', label: 'End', type: 'time' },
        { name: 'venue', label: 'Venue' }, { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'status', label: 'Status', type: 'select', options: ['active', 'cancelled', 'archived'], default: 'active' }, publish,
      ],
      columns: ['name', 'recurrence', 'weekday', 'startTime', 'published', 'status'], create: 'services.manage', edit: 'services.manage',
      render: { weekday: (r) => (r.recurrence === 'weekly' ? WEEKDAYS[Number(r.weekday)] : r.date) },
    },
    programme: {
      collection: 'serviceAssignments', title: 'Service programme', singular: 'programme',
      description: 'Theme, preacher and who does what on a particular date.',
      fields: [
        { name: 'serviceId', label: 'Service', type: 'select', required: true, options: services.rows.map((s) => [s.id, s.name] as [string, string]) },
        { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'theme', label: 'Theme' }, { name: 'preacher', label: 'Preacher' },
        { name: 'coordinator', label: 'Service coordinator' }, { name: 'worshipLeader', label: 'Worship leader' }, { name: 'prayerLeader', label: 'Prayer leader' },
        { name: 'scriptureReader', label: 'Scripture reader' }, { name: 'announcer', label: 'Announcements' }, { name: 'offeringCoordinator', label: 'Offering coordinator' },
        { name: 'otherRoles', label: 'Other segments and people', type: 'textarea' },
        { name: 'flyerUrl', label: 'Programme graphic (shown in the home page "Coming up" slides)', type: 'image' }, publish,
      ],
      columns: ['date', 'serviceName', 'theme', 'preacher', 'published'], create: 'services.manage', edit: 'services.manage', remove: 'services.manage',
      transform: (v) => ({ ...v, serviceName: serviceName(v.serviceId) }),
    },
    events: {
      collection: 'events', title: 'Events', singular: 'event',
      fields: [
        { name: 'title', label: 'Title', required: true, max: 150 }, { name: 'eventType', label: 'Type', type: 'select', options: ['programme', 'convention', 'retreat', 'vigil', 'conference', 'other'] }, { name: 'endTime', label: 'End time', type: 'time' },
        { name: 'date', label: 'Start date', type: 'date', required: true }, { name: 'endDate', label: 'End date', type: 'date' },
        { name: 'startTime', label: 'Start time', type: 'time' }, { name: 'venue', label: 'Venue' },
        { name: 'description', label: 'Description', type: 'textarea' }, { name: 'posterUrl', label: 'Public poster', type: 'image' },
        { name: 'status', label: 'Status', type: 'select', options: ['active', 'cancelled', 'archived'], default: 'active' },
        { name: 'registrationOpen', label: 'Allow online registration', type: 'checkbox' }, publish,
      ],
      columns: ['title', 'date', 'venue', 'registrationOpen', 'published', 'status'], create: 'events.manage', edit: 'events.manage', remove: 'events.manage',
    },
    registrations: {
      collection: 'eventRegistrations', title: 'Event registrations', singular: 'registration',
      fields: ['eventTitle', 'fullName', 'phone', 'email', 'guests'].map((name) => ({ name, label: name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()) })),
      columns: ['eventTitle', 'fullName', 'phone', 'email', 'guests'], remove: 'events.manage', exportPermission: 'events.manage',
    },
    announcements: {
      collection: 'announcements', title: 'Announcements', singular: 'announcement',
      fields: [
        { name: 'title', label: 'Title', required: true, max: 150 }, { name: 'body', label: 'Message', type: 'textarea', required: true },
        { name: 'kind', label: 'Kind', type: 'select', options: ['general', 'service', 'event', 'emergency'], default: 'general' },
        { name: 'audience', label: 'Audience', type: 'select', required: true, options: [['public', 'Everyone (public website)'], ['members', 'All signed-in members'], ['branch', 'Members of this branch'], ['department', 'One department']] },
        { name: 'departmentId', label: 'Department (if audience is a department)', type: 'select', options: deptOptions },
        { name: 'publishDate', label: 'Publish from', type: 'date' }, { name: 'expiryDate', label: 'Expires', type: 'date' },
        { name: 'published', label: 'Published', type: 'checkbox' },
      ],
      columns: ['title', 'audience', 'publishDate', 'published'], create: 'communications.publish', edit: 'communications.publish', remove: 'communications.publish',
      defaults: { departmentId: '' },
    },
    sermons: {
      collection: 'sermons', title: 'Sermons and messages', singular: 'message',
      fields: [
        { name: 'title', label: 'Title', required: true }, { name: 'speaker', label: 'Speaker' }, { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'scripture', label: 'Scripture' }, { name: 'description', label: 'Short description', type: 'textarea' }, { name: 'category', label: 'Series or category' }, { name: 'mediaUrl', label: 'Video or audio link', type: 'url' }, { name: 'thumbnailUrl', label: 'Thumbnail', type: 'image' }, publish,
      ],
      columns: ['title', 'speaker', 'date', 'published'], create: 'communications.publish', edit: 'communications.publish', remove: 'communications.publish',
    },
    departments: {
      collection: 'departments', title: 'Departments', singular: 'department',
      fields: [
        { name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'meetingSchedule', label: 'Meeting schedule' }, { name: 'leaderName', label: 'Leader (shown publicly, only if approved)' },
        { name: 'howToJoin', label: 'How to join', type: 'textarea' }, { name: 'imageUrl', label: 'Public photo', type: 'image' },
        { name: 'public', label: 'List on the public website', type: 'checkbox' },
        { name: 'status', label: 'Status', type: 'select', options: ['active', 'archived'], default: 'active' },
      ],
      columns: ['name', 'meetingSchedule', 'public', 'status'], create: 'departments.manage', edit: 'departments.manage', remove: 'records.delete',
      actions: (r) => <a className="btn btn-primary" href={`#/portal/departments/${r.id}`}>Open</a>,
    },
    branches: {
      collection: 'branches', title: 'Branches', singular: 'branch', branchScoped: false,
      fields: [
        { name: 'name', label: 'Branch name', required: true }, { name: 'address', label: 'Address' }, { name: 'phone', label: 'Phone', type: 'tel' },
        { name: 'public', label: 'Show on the public website', type: 'checkbox', default: true },
      ],
      columns: ['name', 'address', 'phone', 'public'], create: 'branches.manage', edit: 'branches.manage',
    },
    meetings: {
      collection: 'meetings', title: 'Meetings', singular: 'meeting',
      fields: meetingFields(people, deptOptions),
      columns: ['title', 'date', 'startTime', 'meetingType', 'status'], create: 'meetings.manage', edit: 'meetings.manage',
      defaults: { departmentId: '', participantUids: [] },
      actions: (r) => <NotesButton meeting={r} />,
    },
    tasks: {
      collection: 'tasks', title: 'Tasks', singular: 'task',
      fields: taskFields(people, deptOptions),
      columns: ['title', 'assigneeUid', 'priority', 'dueDate', 'status'], create: 'tasks.manage', edit: 'tasks.manage', remove: 'tasks.manage',
      defaults: { departmentId: '' },
      render: { assigneeUid: (r) => people.find(([u]) => u === r.assigneeUid)?.[1] ?? '—' },
      afterSave: async (_id, v, old) => {
        if (v.assigneeUid && v.assigneeUid !== old?.assigneeUid) await notify(profile!, v.assigneeUid, 'New task', v.title, '/portal/tasks');
      },
    },
    pastoral: {
      collection: 'pastoralCare', title: 'Pastoral care (confidential)', singular: 'record', remove: 'pastoral.manage',
      fields: [
        { name: 'personName', label: 'Person', required: true }, { name: 'kind', label: 'Kind', type: 'select', options: ['visitation', 'counselling', 'welfare', 'prayer', 'other'] },
        { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'notes', label: 'Confidential notes', type: 'textarea', required: true },
        { name: 'nextAction', label: 'Next action' }, { name: 'status', label: 'Status', type: 'select', options: ['open', 'closed'], default: 'open' },
      ],
      columns: ['personName', 'kind', 'date', 'status'], create: 'pastoral.manage', edit: 'pastoral.manage',
    },
    prayers: {
      collection: 'prayerRequests', title: 'Prayer requests (confidential)', singular: 'request', remove: 'pastoral.manage',
      fields: [{ name: 'name', label: 'Name' }, { name: 'contact', label: 'Contact' }, { name: 'request', label: 'Request' }, { name: 'createdAt', label: 'Received' }],
      columns: ['name', 'contact', 'request', 'createdAt'],
      render: { request: (r) => <span className="whitespace-pre-line">{r.request}</span> },
    },
    corrections: {
      collection: 'correctionRequests', title: 'Profile correction requests', singular: 'request',
      fields: [{ name: 'memberName', label: 'Member' }, { name: 'message', label: 'Requested change', type: 'textarea' }, { name: 'status', label: 'Status', type: 'select', options: ['open', 'done', 'declined'] }],
      columns: ['memberName', 'message', 'status'], edit: 'members.update', remove: 'members.update',
    },
    reports: {
      collection: 'messageReports', title: 'Reported messages', singular: 'report', branchScoped: false,
      fields: [{ name: 'body', label: 'Reported message' }, { name: 'reason', label: 'Reason' }, { name: 'createdAt', label: 'When' }],
      columns: ['body', 'reason', 'createdAt'],
    },
    audit: {
      collection: 'auditLogs', title: 'Audit log', singular: 'entry', branchScoped: false, orderBy: ['at', 'desc'],
      description: 'Who did what. Entries cannot be edited or deleted from the app.',
      fields: [{ name: 'at', label: 'When' }, { name: 'actorName', label: 'Who' }, { name: 'action', label: 'Action' }, { name: 'target', label: 'Record' }, { name: 'summary', label: 'Summary' }],
      columns: ['at', 'actorName', 'action', 'target', 'summary'], exportPermission: 'audit.view',
    },
  } satisfies Record<string, ResourceConfig>;
  return configs as Record<keyof typeof configs, ResourceConfig>;
}

export function meetingFields(people: [string, string][], depts?: [string, string][]): Field[] {
  return [
    { name: 'title', label: 'Title', required: true }, { name: 'meetingType', label: 'Type', type: 'select', options: ['church', 'leadership', 'department', 'branch', 'special'] },
    { name: 'date', label: 'Date', type: 'date', required: true }, { name: 'startTime', label: 'Start', type: 'time' }, { name: 'endTime', label: 'End', type: 'time' },
    { name: 'venue', label: 'Venue' }, ...(depts ? [{ name: 'departmentId', label: 'Department', type: 'select', options: depts } as Field] : []),
    { name: 'participantUids', label: 'Participants', type: 'multiselect', options: people, help: 'Hold Ctrl or Cmd to pick several. Only members with accounts are listed.' },
    { name: 'agenda', label: 'Agenda', type: 'textarea' },
    { name: 'status', label: 'Status', type: 'select', options: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
  ];
}

export function taskFields(people: [string, string][], depts?: [string, string][]): Field[] {
  return [
    { name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'assigneeUid', label: 'Assigned to', type: 'select', options: people },
    ...(depts ? [{ name: 'departmentId', label: 'Department', type: 'select', options: depts } as Field] : []),
    { name: 'priority', label: 'Priority', type: 'select', options: ['low', 'normal', 'high'], default: 'normal' },
    { name: 'dueDate', label: 'Due date', type: 'date' }, { name: 'status', label: 'Status', type: 'select', options: TASK_STATUSES, default: 'not_started' },
    { name: 'completionNotes', label: 'Completion notes', type: 'textarea' },
  ];
}

export function NotesButton({ meeting }: { meeting: Row }) {
  const { profile } = useSession();
  return (
    <Button variant="secondary" onClick={async () => {
      const old = await backend.get('meetingNotes', meeting.id).catch(() => null);
      const notes = prompt('Confidential meeting notes and action items (visible to meeting managers and the department head):', old?.notes ?? '');
      if (notes === null) return;
      await backend.set('meetingNotes', meeting.id, {
        organizationId: meeting.organizationId, branchId: meeting.branchId, departmentId: meeting.departmentId ?? '',
        notes: notes.slice(0, 5000), updatedBy: profile!.id, updatedAt: backend.now(),
      }).catch(() => alert('You do not have permission to save notes for this meeting.'));
    }}>Notes</Button>
  );
}
