import { useCallback, useEffect, useMemo, useState } from 'react';
import type { UserProfile } from '../../../features/auth/types';
import type { LeaveApplication, LeaveCardEntry, LeaveProfile, LeaveSignatories } from '../../../features/leave/types';
import { balancesAt, defaultLeaveProfile, type Balances } from '../../../lib/leaveCredits';
import {
  emptySignatories, watchLeaveApplications, watchLeaveCardEntries, watchLeaveProfile, watchLeaveProfiles, watchSignatories,
} from '../../../lib/leaveStore';

/**
 * Live leave data. Admins receive every staff member's records; everyone else
 * only their own, which is all firestore.rules lets them read.
 */
export function useLeaveData(profile: UserProfile | null, isAdmin: boolean) {
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [profiles, setProfiles] = useState<LeaveProfile[]>([]);
  const [entries, setEntries] = useState<LeaveCardEntry[]>([]);
  const [signatories, setSignatories] = useState<LeaveSignatories>(() => emptySignatories());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    const onError = (err: Error) => { setError(err.message); setLoading(false); };
    const own = isAdmin ? undefined : profile.uid;
    setLoading(true); setError('');
    const stops = [
      watchLeaveApplications((items) => { setApplications(items); setLoading(false); }, onError, own),
      isAdmin
        ? watchLeaveProfiles(setProfiles, onError)
        : watchLeaveProfile(profile.uid, (item) => setProfiles([item]), onError),
      watchLeaveCardEntries(setEntries, onError, own),
      watchSignatories(setSignatories, onError),
    ];
    return () => stops.forEach((stop) => stop());
  }, [profile, isAdmin]);

  const profileMap = useMemo(() => new Map(profiles.map((item) => [item.uid, item])), [profiles]);
  /** The stored profile, or the default (Teacher, no balances) when none is saved yet. */
  const profileOf = useCallback((uid: string) => profileMap.get(uid) ?? defaultLeaveProfile(uid), [profileMap]);
  const balancesOf = useCallback(
    (uid: string): Balances => balancesAt(profileOf(uid), applications, entries),
    [profileOf, applications, entries],
  );

  return { applications, entries, signatories, loading, error, setError, profileOf, balancesOf };
}

export type LeaveData = ReturnType<typeof useLeaveData>;

/** Newest first: by start date, then by filing time. */
export const byNewest = (a: LeaveApplication, b: LeaveApplication) =>
  b.from.localeCompare(a.from) || b.createdAt - a.createdAt;
