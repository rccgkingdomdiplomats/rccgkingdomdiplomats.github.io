import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/services/backend';
import type { ListOptions, Row, Where } from './types';
import { env } from '@/config/env';

export function useList(col: string, options: ListOptions & { enabled?: boolean } = {}) {
  const { enabled = true, ...query } = options;
  const result = useQuery({
    queryKey: [col, query],
    queryFn: async () => (await backend.list(col, query)).rows,
    enabled,
  });
  return { ...result, rows: (result.data ?? []) as Row[] };
}

export function useDoc(col: string, id: string | undefined) {
  return useQuery({ queryKey: [col, 'doc', id], queryFn: () => backend.get(col, id!), enabled: !!id });
}

/** Runs a write, then refreshes cached data. */
export function useAction<T>(fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries() });
}

export const orgWhere: Where[] = [['organizationId', '==', env.orgId]];

/** Audit entries record which fields changed, never their values. */
export async function audit(actor: Row, action: string, target: string, summary = '') {
  await backend.set('auditLogs', backend.newId('auditLogs'), {
    organizationId: actor.organizationId, branchId: actor.branchId ?? '', actorUid: actor.id,
    actorName: actor.displayName ?? actor.email ?? '', action, target, summary: summary.slice(0, 300), at: backend.now(),
  }).catch((e) => console.warn('Audit entry could not be written', e));
}

export async function notify(sender: Row, userId: string, title: string, body: string, link = '', departmentId = '') {
  if (!userId) return;
  await backend.set('notifications', backend.newId('notifications'), {
    organizationId: sender.organizationId, userId, title, body, link, departmentId, read: false, createdAt: backend.now(),
  }).catch((e) => console.warn('Notification could not be sent', e));
}

export function friendlyError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  const map: Record<string, string> = {
    'permission-denied': 'You do not have permission to do that.',
    'auth/invalid-credential': 'The email or password is incorrect.',
    'auth/email-already-in-use': 'An account already exists for this email.',
    'auth/weak-password': 'Use a password of at least 8 characters.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site and try again.',
    'auth/unauthorized-domain': 'This website address is not yet authorised in Firebase (Authentication, Settings, Authorized domains).',
    'auth/operation-not-allowed': 'Google sign-in is not turned on in Firebase yet.',
    'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
    'auth/network-request-failed': 'Network problem. Check your connection.',
    'failed-precondition': 'The database needs an index. Deploy firestore.indexes.json (see setup guide).',
    'resource-exhausted': 'The free daily quota has been used up. Try again tomorrow.',
  };
  return map[e?.code ?? ''] ?? e?.message ?? 'Something went wrong.';
}
