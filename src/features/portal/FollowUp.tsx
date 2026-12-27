import { useState } from 'react';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, orgWhere, useAction, useList } from '@/services/data';
import { Form, type Values } from '@/components/Form';
import { Badge, Button, Card, Empty, ErrorNote, Modal, PageHeader } from '@/components/ui';
import { formatDate, formatDateTime, toDate } from '@/utils/format';
import type { Row } from '@/services/types';
import { memberNumber, VISITOR_STATUSES } from '../admin/configs';

export function FollowUpButton({ visitor }: { visitor: Row }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Follow-up</Button>
      {open && <Modal title={`Follow-up: ${visitor.fullName}`} onClose={() => setOpen(false)}><History visitor={visitor} /></Modal>}
    </>
  );
}

function History({ visitor }: { visitor: Row }) {
  const session = useSession();
  const me = session.profile!;
  const q = useList('followUps', { where: [...orgWhere, ['branchId', '==', visitor.branchId], ['subjectId', '==', visitor.id]] });
  const log = useAction(async (v: Values) => {
    await backend.set('followUps', backend.newId('followUps'), {
      organizationId: visitor.organizationId, branchId: visitor.branchId, subjectId: visitor.id, byUid: me.id, byName: me.displayName,
      status: v.status, note: v.note, nextFollowUp: v.nextFollowUp, at: backend.now(),
    });
    await backend.update('visitors', visitor.id, { status: v.status, nextFollowUp: v.nextFollowUp, updatedAt: backend.now() });
  });
  const convert = useAction(async () => {
    const id = `visitor_${visitor.id}`;
    await backend.set('members', id, {
      organizationId: visitor.organizationId, branchId: visitor.branchId, memberNumber: memberNumber(), fullName: visitor.fullName, phone: visitor.phone ?? '',
      email: visitor.email ?? '', contactPreference: visitor.contactMethod ?? '', category: 'new_convert', status: 'active', userId: '', createdBy: me.id, createdAt: backend.now(),
    });
    await backend.update('visitors', visitor.id, { status: 'converted_to_member', updatedAt: backend.now() });
    await audit(me, 'visitors.convert', visitor.id);
  });
  const rows = [...q.rows].sort((a, b) => (toDate(b.at)?.getTime() ?? 0) - (toDate(a.at)?.getTime() ?? 0));
  return (
    <>
      {!visitor.consent && <p className="mb-2 rounded bg-amber-50 p-2 text-sm">This visitor has not consented to follow-up contact.</p>}
      <p className="mb-2 text-sm">{[visitor.phone, visitor.email].filter(Boolean).join(' · ')} · prefers {visitor.contactMethod || 'not stated'}</p>
      <Form resetOnDone submitLabel="Record" onSubmit={(v) => log.mutateAsync(v)} initial={{ status: visitor.status }} fields={[
        { name: 'status', label: 'Outcome / status', type: 'select', required: true, options: VISITOR_STATUSES },
        { name: 'nextFollowUp', label: 'Next contact date', type: 'date' },
        { name: 'note', label: 'Note (no confidential pastoral details)', type: 'textarea', required: true, max: 1000 },
      ]} />
      {session.can('members.create') && visitor.status !== 'converted_to_member' && <Button variant="secondary" className="mt-3" onClick={() => convert.mutate(undefined)}>Convert to member</Button>}
      <ErrorNote error={q.error ?? convert.error} />
      <ul className="mt-4 text-sm">{rows.map((r) => <li key={r.id} className="border-t border-slate-100 py-2"><Badge>{r.status}</Badge> {r.note}<p className="text-xs text-slate-600">{r.byName} · {formatDateTime(r.at)}</p></li>)}</ul>
    </>
  );
}

export function MyFollowUps() {
  const { profile } = useSession();
  const q = useList('visitors', { where: [...orgWhere, ['assignedTo', '==', profile!.id]] });
  const rows = q.rows.filter((v) => !['closed', 'converted_to_member'].includes(v.status));
  return (
    <>
      <PageHeader title="My follow-ups" />
      <ErrorNote error={q.error} />
      {rows.length === 0 ? <Empty>No visitors are assigned to you.</Empty> : rows.map((v) => (
        <Card key={v.id} className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div><p className="font-semibold">{v.fullName} <Badge>{v.status}</Badge></p><p className="text-sm">{v.phone} {v.nextFollowUp && `· next ${formatDate(v.nextFollowUp)}`}</p></div>
          <FollowUpButton visitor={v} />
        </Card>
      ))}
    </>
  );
}
