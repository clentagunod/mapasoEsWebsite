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
  rank?: string;
  advisory?: string;
  designation?: string[];
}
