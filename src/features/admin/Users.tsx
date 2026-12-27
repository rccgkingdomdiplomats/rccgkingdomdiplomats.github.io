import { useState } from 'react';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, notify, useAction, useList } from '@/services/data';
import { assignableRoles, roleLabel } from '@/config/permissions';
import permissions from '@/config/permissions.json';
import { Form, type Field, type Values } from '@/components/Form';
import { useBranches } from '@/components/Resource';
import { Badge, Button, Empty, ErrorNote, Loading, Modal, PageHeader, Table, Tabs } from '@/components/ui';
import type { Row } from '@/services/types';
import { memberNumber } from './configs';
import { ApplicationDetails, applicationToMember } from '@/features/auth/application';

const ALL_PERMISSIONS = [...new Set(Object.values(permissions.roles).flat())].filter((p) => p !== '*').sort();

export function Users() {
  const session = useSession();
  const me = session.profile!;
  const [tab, setTab] = useState('pending');
  const [editing, setEditing] = useState<Row | null>(null);
  const users = useList('users', { where: [...session.scope, ['status', '==', tab]] });
  const members = useList('members', { where: session.scope, enabled: session.can('members.view') });
  const branches = useBranches();
  const roles = assignableRoles(me as any);
  const manageable = (u: Row) => u.id !== me.id && u.role !== 'owner' && roles.includes(u.role);

  const save = useAction(async ({ user, v }: { user: Row; v: Values }) => {
    let memberId: string = v.memberId === 'new' ? '' : v.memberId;
    if (v.memberId === 'new') {
      memberId = backend.newId('members');
      await backend.set('members', memberId, {
        organizationId: user.organizationId, branchId: v.branchId, fullName: user.displayName, email: user.email, phone: user.phone ?? '',
        ...applicationToMember(user.application), memberNumber: memberNumber(), category: 'member', status: 'active', userId: user.id, createdBy: me.id, createdAt: backend.now(),
      });
    } else if (memberId && memberId !== user.memberId) {
      await backend.update('members', memberId, { userId: user.id });
    }
    const branchIds = [...new Set([v.branchId, ...v.branchIds])];
    await backend.update('users', user.id, {
      status: v.status, role: v.role, branchId: v.branchId, branchIds, memberId, reviewedBy: me.id, reviewedAt: backend.now(),
      ...(me.role === 'owner' ? { grants: v.grants } : {}),
    });
    // Keep department records pointing at the login account.
    if (memberId && session.can('departments.manage')) {
      const links = await backend.list('departmentMemberships', { where: [...session.scope, ['memberId', '==', memberId]] });
      await Promise.all(links.rows.map((l) => backend.update('departmentMemberships', l.id, { userId: user.id })));
    }
    await audit(me, user.status !== v.status ? `users.${v.status}` : 'users.update', user.id, `Role ${user.role} -> ${v.role}`);
    if (user.status !== v.status && v.status === 'active') await notify(me, user.id, 'Welcome', 'Your account has been approved.', '/portal');
    setEditing(null);
  });

  const remove = useAction(async (u: Row) => {
    if (!confirm(`Delete the application from ${u.displayName}? Their sign-in itself stays in Firebase Authentication until you remove it there. This cannot be undone.`)) return;
    await backend.remove('users', u.id);
    await audit(me, 'users.delete_application', u.id);
  });

  const fields = (u: Row): Field[] => [
    { name: 'status', label: 'Account status', type: 'select', required: true, options: ['pending', 'active', 'rejected', 'disabled'], default: u.status === 'pending' ? 'active' : u.status },
    { name: 'role', label: 'Role', type: 'select', required: true, options: roles.map((r) => [r, roleLabel(r)] as [string, string]), default: u.role === 'visitor' ? 'member' : u.role },
    { name: 'branchId', label: 'Home branch', type: 'select', required: true, options: branches.map((b) => [b.id, b.name] as [string, string]) },
    { name: 'branchIds', label: 'Additional branches they may manage', type: 'multiselect', options: branches.map((b) => [b.id, b.name] as [string, string]) },
    { name: 'memberId', label: 'Member record', type: 'select', default: u.memberId ?? (session.can('members.create') ? 'new' : ''), options: [
      ['new', 'Create a new member record'],
      ...members.rows.filter((m) => !m.userId || m.userId === u.id).map((m) => [m.id, `${m.fullName} (${m.memberNumber})`] as [string, string]),
    ] },
    ...(me.role === 'owner' ? [{ name: 'grants', label: 'Extra permissions (owner only)', type: 'multiselect', options: ALL_PERMISSIONS.map((p) => [p, p] as [string, string]) } as Field] : []),
  ];

  return (
    <>
      <PageHeader title="Accounts and approvals" description="Approve applications and assign roles. Owners can only be appointed in the Firebase console." />
      <Tabs value={tab} onChange={setTab} tabs={[['pending', 'Awaiting approval'], ['active', 'Active'], ['rejected', 'Rejected'], ['disabled', 'Disabled']]} />
      <ErrorNote error={users.error ?? remove.error} />
      {users.isLoading ? <Loading /> : users.rows.length === 0 ? <Empty>No accounts here.</Empty> : (
        <Table head={['Name', 'Email', 'Phone', 'Role', '']} rows={users.rows.map((u) => ({
          key: u.id, cells: [u.displayName, u.email, u.phone || '—', <Badge>{u.role}</Badge>,
            manageable(u) && session.can('users.manage') ? <span className="flex gap-1"><Button variant="secondary" onClick={() => setEditing(u)}>Review</Button>
              {['pending', 'rejected'].includes(u.status) && u.role === 'visitor' && <Button variant="ghost" onClick={() => remove.mutate(u)}>Delete</Button>}</span> : null],
        }))} />
      )}
      {editing && (
        <Modal title={`Review ${editing.displayName}`} onClose={() => setEditing(null)}>
          <ApplicationDetails user={editing} />
          <Form key={members.rows.length} fields={fields(editing)} initial={{ branchId: editing.branchId, branchIds: editing.branchIds ?? [], grants: editing.grants ?? [] }}
            onSubmit={(v) => save.mutateAsync({ user: editing, v })} />
        </Modal>
      )}
    </>
  );
}
