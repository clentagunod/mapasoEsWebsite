import { createContext, useContext } from 'react';
import type { UserProfile } from './types';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut'; error?: string }
  | { status: 'signedIn'; profile: UserProfile };

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth() {
  const state = useContext(AuthContext);
  if (!state) throw new Error('useAuth must be used inside <AuthProvider>.');
  return state;
}
