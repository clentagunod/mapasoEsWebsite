import { LEAVE_STATUSES } from '../leave/types';
import type { NameParts } from '../../lib/personName';

export const USER_ROLES = ['school_admin', 'teacher', 'developer'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Roles that can currently use the portal. */
export const ENABLED_ROLES: readonly UserRole[] = ['school_admin', 'teacher', 'developer'];

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  photoURL?: string;
  /** Job title, e.g. "Teacher III". Older accounts stored it as `rank`. */
  position?: string;
  /** Monthly salary as typed, e.g. "30,024.00". Printed on CS Form 6. Only the owner and admins can read it. */
  salary?: string;
  advisory?: string;
  designation?: string[];
  /** Legal name parts. Missing for accounts saved before names were split. */
  nameParts?: NameParts;
}

/*
 * Personal portal preferences, stored at users/{uid}/preferences/portal. Only
 * the owner can read or write them. Keep the allowed values in sync with
 * firestore.rules.
 */
export const LEAVE_STATUS_FILTERS = ['', ...LEAVE_STATUSES] as const;
export const LEAVE_PAGE_SIZES = [25, 50, 100] as const;
export const DASHBOARD_RECENT_COUNTS = [5, 8, 15] as const;

export interface PortalPreferences {
  /** Status the Leave Management list starts filtered by ('' = all). */
  leaveStatusFilter: (typeof LEAVE_STATUS_FILTERS)[number];
  /** Leave applications shown before "Show more". */
  leavePageSize: (typeof LEAVE_PAGE_SIZES)[number];
  /** Items in the dashboard "Recent activity" list. */
  dashboardRecentCount: (typeof DASHBOARD_RECENT_COUNTS)[number];
}

export const DEFAULT_PREFERENCES: PortalPreferences = { leaveStatusFilter: '', leavePageSize: 50, dashboardRecentCount: 8 };

/** Session stamps at users/{uid}/activity/session, in epoch ms (0 = never). Server time only. */
export interface SessionActivity {
  lastLoginAt: number;
  lastSeenAt: number;
}
