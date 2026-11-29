import { Outlet } from 'react-router';
import { AuthProvider } from '../features/auth/AuthProvider';

/** Only login and portal routes load Firebase, so public pages stay light. */
export default function AuthShell() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}
