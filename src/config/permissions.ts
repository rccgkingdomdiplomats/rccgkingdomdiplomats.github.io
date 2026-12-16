import data from './permissions.json';

export type Role = keyof typeof data.roles;
export const ROLES = Object.keys(data.roles) as Role[];
const roles = data.roles as Record<string, string[]>;
const assignable = data.assignable as Record<string, string[]>;

export interface AccessUser {
  status?: string;
  role?: string;
  grants?: string[];
  branchIds?: string[];
}

/** UI convenience only. Firestore Security Rules are what actually enforce access. */
export function can(user: AccessUser | null | undefined, permission: string): boolean {
  if (!user || user.status !== 'active') return false;
  const list = roles[user.role ?? ''] ?? [];
  return list.includes('*') || list.includes(permission) || (user.grants ?? []).includes(permission);
}

export const isOrgWide = (user: AccessUser | null | undefined) => !!user && data.orgWide.includes(user.role ?? '');
export const assignableRoles = (user: AccessUser | null | undefined): string[] => assignable[user?.role ?? ''] ?? [];
export const isStaff = (user: AccessUser | null | undefined) =>
  user?.status === 'active' && ((roles[user.role ?? ''] ?? []).length > 0 || (user.grants ?? []).length > 0);
export const roleLabel = (role: string) => role.split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
