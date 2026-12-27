import type { Field, Values } from '@/components/Form';
import { formatDate } from '@/utils/format';
import type { Row } from '@/services/types';

/** Personal details a new registrant can give before an administrator approves the account. All optional except where noted at sign-up. */
export const APPLICATION_FIELDS: Field[] = [
  { name: 'preferredName', label: 'Preferred name', max: 100 },
  { name: 'dob', label: 'Date of birth', type: 'date' },
  { name: 'gender', label: 'Gender', type: 'select', options: ['female', 'male'] },
  { name: 'maritalStatus', label: 'Marital status', type: 'select', options: ['single', 'married', 'widowed', 'divorced', 'separated'] },
  { name: 'occupation', label: 'Occupation', max: 100 },
  { name: 'address', label: 'Home address', max: 300 },
  { name: 'baptismStatus', label: 'Baptism', type: 'select', options: ['not_baptized', 'candidate', 'baptized'] },
  { name: 'baptismDate', label: 'Baptism date', type: 'date' },
  { name: 'emergencyContact', label: 'Emergency contact (name and phone)', max: 200 },
  { name: 'contactPreference', label: 'Best way to reach you', type: 'select', options: ['phone', 'whatsapp', 'email', 'none'] },
];

const KEYS = APPLICATION_FIELDS.map((f) => f.name);

/** Keeps only the known fields and drops empty ones, so the stored application stays small. */
export function cleanApplication(values: Values): Record<string, string> {
  return Object.fromEntries(KEYS.map((k) => [k, String(values[k] ?? '').trim()]).filter(([, v]) => v));
}

/** What the application becomes on a new member record. */
export function applicationToMember(application: Record<string, string> | undefined): Record<string, string> {
  const a = application ?? {};
  return Object.fromEntries(['preferredName', 'dob', 'gender', 'address', 'baptismStatus', 'baptismDate', 'emergencyContact', 'contactPreference'].filter((k) => a[k]).map((k) => [k, a[k]]));
}

export function ApplicationDetails({ user }: { user: Row }) {
  const a = (user.application ?? {}) as Record<string, string>;
  const rows: [string, string][] = [['Name', user.displayName], ['Email', user.email], ['Phone', user.phone],
    ...APPLICATION_FIELDS.filter((f) => a[f.name]).map((f) => [f.label, f.type === 'date' ? formatDate(a[f.name]) : a[f.name].replace(/_/g, ' ')] as [string, string])];
  return (
    <dl className="mb-4 grid gap-x-6 gap-y-2 rounded-xl bg-(--paper) p-4 text-sm sm:grid-cols-2">
      {rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-slate-600">{k}</dt><dd className="font-medium">{v}</dd></div>)}
      {Object.keys(a).length === 0 && <p className="sm:col-span-2 text-slate-600">This person gave no extra details.</p>}
    </dl>
  );
}
