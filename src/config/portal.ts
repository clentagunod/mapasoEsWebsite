import type { IconName } from '../components/ui/Icon';
import type { UserRole } from '../features/auth/types';

export interface PortalPage {
  /** URL under /portal. "" is the dashboard. */
  path: string;
  label: string;
  description: string;
  icon: IconName;
  /** Utility pages are listed at the bottom of the sidebar instead of the main menu. */
  utility?: boolean;
  /** Roles that may open this page */
  roles: UserRole[];
}

const allStaff: UserRole[] = ['school_admin', 'teacher', 'developer'];

/** Add a line here to get a sidebar link and a protected route. */
export const portalPages: PortalPage[] = [
  { path: '', label: 'Dashboard', description: 'Overview of school records and recent activity.', icon: 'grid', roles: allStaff },
  { path: 'school-reports', label: 'School Reports', description: 'Submit and manage school reports.', icon: 'reports', roles: allStaff },
  { path: 'school-materials', label: 'School Materials', description: 'Shared teaching and school materials.', icon: 'book', roles: allStaff },
  { path: 'hr-matters', label: 'HR Matters', description: 'Staff profiles and personnel files.', icon: 'users', roles: allStaff },
  { path: 'property-custodian', label: 'Property Custodian', description: 'School property records.', icon: 'box', roles: ['school_admin', 'developer'] },
  { path: 'settings', label: 'Settings', description: 'Your account and portal access.', icon: 'settings', utility: true, roles: allStaff },
  { path: 'feedback', label: 'Feedback', description: 'Help us improve the staff portal.', icon: 'message', utility: true, roles: allStaff },
];

export const roleLabel = (role: UserRole) =>
  role === 'school_admin' ? 'School administrator' : role === 'developer' ? 'Developer' : 'Teacher';
