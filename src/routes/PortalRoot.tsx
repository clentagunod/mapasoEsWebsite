import { PortalLayout } from '../components/layout/PortalLayout';
import type { PortalPage as PortalPageInfo } from '../config/portal';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { ENABLED_ROLES } from '../features/auth/types';
import { PortalPage } from '../pages/portal/PortalPage';

export function PortalRoot() {
  return (
    <ProtectedRoute roles={[...ENABLED_ROLES]}>
      <PortalLayout />
    </ProtectedRoute>
  );
}

export function createPortalPage(page: PortalPageInfo) {
  return function GuardedPortalPage() {
    return (
      <ProtectedRoute roles={page.roles}>
        <PortalPage page={page} />
      </ProtectedRoute>
    );
  };
}
