import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useState, type ReactNode } from 'react';
import { auth } from '../../lib/firebase';
import { AuthContext, type AuthState } from './AuthContext';
import { consumeFreshSignIn, fetchProfile, logout } from './authService';
import { recordAuditEvent } from '../../lib/auditService';
import { touchSession } from '../../lib/userStore';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(auth ? { status: 'loading' } : { status: 'signedOut' });

  useEffect(() => {
    if (!auth) return;
    // "latest" ignores slow replies that arrive after the user has changed.
    let latest = 0;
    let rejection: string | undefined;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      const request = ++latest;
      if (!user) {
        setState({ status: 'signedOut', error: rejection });
        rejection = undefined;
        return;
      }
      setState({ status: 'loading' });
      try {
        const profile = await fetchProfile(user);
        if (request !== latest) return;
        if (profile) {
          setState({ status: 'signedIn', profile });
          const freshSignIn = consumeFreshSignIn();
          if (freshSignIn) void recordAuditEvent('LOGIN', { sheet: 'users', recordId: profile.uid, newValue: { name: profile.displayName, role: profile.role } });
          // Once per sign-in or page load. Like auditing, a failed stamp never blocks the portal.
          touchSession(profile.uid, freshSignIn).catch(() => undefined);
          return;
        }
        rejection = 'This account has no access to the portal. Ask the school administrator.';
      } catch {
        if (request !== latest) return;
        rejection = 'Could not load your account. Check your connection and try again.';
      }
      consumeFreshSignIn();
      await logout();
    });

    return () => {
      latest++;
      unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
