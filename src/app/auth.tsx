import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { backend } from '@/services/backend';
import type { AuthUser, Row, Where } from '@/services/types';
import { can, isOrgWide, isStaff } from '@/config/permissions';
import { env } from '@/config/env';
import { churchDefaults, type ChurchSettings } from '@/config/church.config';

interface Session {
  loading: boolean;
  user: AuthUser | null;
  profile: Row | null;
  active: boolean;
  staff: boolean;
  orgWide: boolean;
  can: (permission: string) => boolean;
  /** Selected branch id; '' means all branches (organisation-wide roles only). */
  branch: string;
  setBranch: (id: string) => void;
  /** Filters every staff query needs, so the security rules can verify it. */
  scope: Where[];
  refresh: () => void;
}

const Ctx = createContext<Session>(null!);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);
  const [chosen, setChosen] = useState<string | null>(null);
  const lastUid = useRef<string | null | undefined>(undefined);
  useEffect(() => backend.onAuth((u) => {
    const uid = u?.uid ?? null;
    // When the account changes, drop the previous person's cached data and refetch what is on screen.
    if (lastUid.current !== undefined && lastUid.current !== uid) void client.resetQueries();
    lastUid.current = uid;
    setUser(u);
  }), [client]);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.uid],
    queryFn: () => backend.get('users', user!.uid),
    enabled: !!user,
  });
  const profile = user ? profileQuery.data ?? null : null;
  const orgWide = isOrgWide(profile as any);
  const own: string[] = profile?.branchIds?.length ? profile.branchIds : [profile?.branchId ?? env.branchId];
  const branch = orgWide ? chosen ?? '' : chosen && own.includes(chosen) ? chosen : own[0];

  const refetch = profileQuery.refetch;
  const refresh = useCallback(() => { void refetch(); }, [refetch]);
  const value = useMemo<Session>(() => {
    const org: Where = ['organizationId', '==', profile?.organizationId ?? env.orgId];
    return {
      loading: user === undefined || (!!user && profileQuery.isLoading),
      user: user ?? null,
      profile,
      active: profile?.status === 'active',
      staff: isStaff(profile as any),
      orgWide,
      can: (p) => can(profile as any, p),
      branch,
      setBranch: setChosen,
      scope: branch ? [org, ['branchId', '==', branch]] : [org],
      refresh,
    };
  }, [user, profile, profileQuery.isLoading, orgWide, branch, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useChurch(): ChurchSettings {
  const { data } = useQuery({ queryKey: ['publicSite'], queryFn: () => backend.get('publicSite', env.orgId), staleTime: 300_000 });
  const merged = { ...churchDefaults, ...(data ?? {}) };
  // Colours saved by the first version of the site are replaced by the current brand colours.
  if (merged.primaryColor === '#1e3a8a') merged.primaryColor = churchDefaults.primaryColor;
  if (merged.accentColor === '#b45309') merged.accentColor = churchDefaults.accentColor;
  // The church name no longer includes "Zonal HQ"; fix any name saved before that change.
  merged.name = merged.name.replace(/\s*Zonal HQ/i, '');
  merged.fullName = merged.fullName.replace(/\s*Zonal HQ/i, '');
  if (merged.name === 'RCCG Kingdom Diplomats') merged.name = merged.fullName;
  if (!merged.missionVision?.trim()) merged.missionVision = churchDefaults.missionVision;
  return merged;
}
