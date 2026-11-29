import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { Loading } from '../../components/ui/Loading';
import { StatusPage } from '../../components/ui/StatusPage';
import { useAuth } from './AuthContext';
import type { UserRole } from './types';

/**
 * Controls what the screen shows. Real data protection comes from firestore.rules.
 */
export function ProtectedRoute({ roles, children }: { roles: UserRole[]; children: ReactNode }) {
  const state = useAuth();
  const location = useLocation();

  if (state.status === 'loading') return <Loading label="Checking your account" />;
  if (state.status === 'signedOut') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (!roles.includes(state.profile.role)) {
    return (
      <StatusPage icon="lock" title="Access restricted" message="Your account does not have permission to open this page.">
        <Link to="/portal" className="button">Go to dashboard</Link>
      </StatusPage>
    );
  }
  return children;
}
