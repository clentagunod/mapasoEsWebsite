import { useEffect, useState } from 'react';
import type { UserProfile } from '../../../features/auth/types';
import type { LeaveApplication } from '../../../features/leave/types';
import type { PersonnelRecord } from '../../../features/personnel/types';
import { listManagedUsers, type ManagedUser } from '../../../lib/adminService';
import { watchFolders, watchSubmissions, type DocumentFolder, type SubmissionRecord } from '../../../lib/documentStore';
import { watchLeaveApplications } from '../../../lib/leaveStore';
import { watchPersonnel } from '../../../lib/personnelStore';
import { errorText } from '../documents/shared';

export interface DashboardData {
  /** Staff accounts (teachers and school admins). Admins only; staff get just themselves. */
  people: ManagedUser[];
  personnel: Map<string, PersonnelRecord>;
  applications: LeaveApplication[];
  folders: DocumentFolder[];
  submissions: SubmissionRecord[];
  /** Still waiting for the staff and leave sources (admins). */
  staffLoading: boolean;
  /** Still waiting for the School Reports folders and submissions. */
  reportsLoading: boolean;
  staffError: string;
  reportsError: string;
}

const REPORTS = 'school-reports';

/**
 * Live data behind the dashboard. Admins load every staff account, employment
 * status and leave application; staff only need School Reports, which they may
 * read already (firestore.rules).
 */
export function useDashboardData(profile: UserProfile, isAdmin: boolean): DashboardData {
  const [people, setPeople] = useState<ManagedUser[]>([]);
  const [personnel, setPersonnel] = useState<Map<string, PersonnelRecord>>(new Map());
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [folders, setFolders] = useState<DocumentFolder[] | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRecord[] | null>(null);
  const [staffReady, setStaffReady] = useState({ people: false, personnel: false, applications: false });
  const [staffError, setStaffError] = useState('');
  const [reportsError, setReportsError] = useState('');

  useEffect(() => {
    const onError = (err: Error) => setReportsError(err.message);
    const stopFolders = watchFolders(REPORTS, setFolders, onError);
    const stopSubmissions = watchSubmissions(REPORTS, setSubmissions, onError);
    return () => { stopFolders(); stopSubmissions(); };
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let live = true;
    const ready = (key: keyof typeof staffReady) => setStaffReady((current) => ({ ...current, [key]: true }));
    const onError = (err: Error) => setStaffError(err.message);
    listManagedUsers()
      .then((users) => {
        if (!live) return;
        setPeople(users.filter((user) => user.role === 'teacher' || user.role === 'school_admin')
          .sort((a, b) => a.displayName.localeCompare(b.displayName)));
        ready('people');
      })
      .catch((err) => { if (live) setStaffError(errorText(err, 'Could not load the staff list.')); });
    const stopPersonnel = watchPersonnel((records) => { setPersonnel(records); ready('personnel'); }, onError);
    const stopLeave = watchLeaveApplications((items) => { setApplications(items); ready('applications'); }, onError);
    return () => { live = false; stopPersonnel(); stopLeave(); };
  }, [isAdmin]);

  const self: ManagedUser = {
    uid: profile.uid, email: profile.email, displayName: profile.displayName, role: profile.role, position: profile.position,
  };
  return {
    people: isAdmin ? people : [self],
    personnel, applications,
    folders: folders ?? [], submissions: submissions ?? [],
    staffLoading: isAdmin && !staffError && !Object.values(staffReady).every(Boolean),
    reportsLoading: !reportsError && (folders === null || submissions === null),
    staffError, reportsError,
  };
}
