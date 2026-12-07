/**
 * Employment status of a staff account, stored at personnel/{uid}. An account
 * without a record is Active. Keep the list in sync with firestore.rules.
 */
export const EMPLOYMENT_STATUSES = ['Active', 'Returned to service', 'Resigned', 'Transferred', 'Deceased'] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

/** Statuses of people still working at the school: they count for leave and required reports. */
export const WORKING_STATUSES: readonly EmploymentStatus[] = ['Active', 'Returned to service'];
export const isWorking = (status: EmploymentStatus) => WORKING_STATUSES.includes(status);

export interface PersonnelRecord {
  uid: string;
  status: EmploymentStatus;
  /** When the status took effect (ISO day) or ''. */
  effectiveDate: string;
  note: string;
  updatedAt: number;
  updatedBy: string;
}

export const defaultPersonnel = (uid: string): PersonnelRecord => ({
  uid, status: 'Active', effectiveDate: '', note: '', updatedAt: 0, updatedBy: '',
});
