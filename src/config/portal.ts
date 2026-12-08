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
  /**
   * Child pages make this entry a sidebar group. A group has no screen of its
   * own: its URL redirects to the first child the user may open. Child paths
   * are full paths under /portal.
   */
  children?: PortalPage[];
}

const allStaff: UserRole[] = ['school_admin', 'teacher', 'developer'];

/** Add a line here to get a sidebar link and a protected route. */
export const portalPages: PortalPage[] = [
  { path: '', label: 'Dashboard', description: 'Overview of school records and recent activity.', icon: 'grid', roles: allStaff },
  { path: 'school-reports', label: 'School Reports', description: 'Submit and manage school reports.', icon: 'reports', roles: allStaff },
  { path: 'school-materials', label: 'Learning Materials', description: 'Shared learning materials, organized by section.', icon: 'book', roles: allStaff },
  {
    path: 'hr-matters', label: 'HR Matters', description: 'Personnel records and leave management.', icon: 'users', roles: allStaff,
    children: [
      { path: 'hr-matters/personnel-records', label: 'Personnel Records', description: 'Staff profiles and personnel files.', icon: 'folder', roles: allStaff },
      { path: 'hr-matters/leave-management', label: 'Leave Management', description: 'Leave applications and leave cards.', icon: 'calendar', roles: allStaff },
    ],
  },
  // Teachers get a view-only list of the items linked to their account (firestore.rules limits what they read).
  { path: 'property-custodian', label: 'Property Custodian', description: 'School property records.', icon: 'box', roles: ['school_admin', 'teacher', 'developer'] },
  { path: 'settings', label: 'Settings', description: 'Your account and portal access.', icon: 'settings', utility: true, roles: allStaff },
  { path: 'feedback', label: 'Feedback', description: 'Help us improve the staff portal.', icon: 'message', utility: true, roles: allStaff },
];

/** Pages, and groups that keep at least one child, that this role may open. */
export function pagesForRole(role: UserRole): PortalPage[] {
  return portalPages.flatMap((page) => {
    if (!page.roles.includes(role)) return [];
    if (!page.children) return [page];
    const children = page.children.filter((child) => child.roles.includes(role));
    return children.length ? [{ ...page, children }] : [];
  });
}

export const roleLabel =(role: UserRole) =>
  role === 'school_admin' ? 'School administrator' : role === 'developer' ? 'Developer' : 'Teacher';
