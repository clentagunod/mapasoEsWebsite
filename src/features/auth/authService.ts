import { signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import { paths } from '../../lib/firestorePaths';
import { readNameParts, readPosition, readSalary } from '../../lib/userFields';
import { ENABLED_ROLES, USER_ROLES, type UserProfile, type UserRole } from './types';

const isRole = (value: unknown): value is UserRole => USER_ROLES.includes(value as UserRole);

/** Reads users/{uid}. Returns null if the account has no usable role. */
export async function fetchProfile(user: User): Promise<UserProfile | null> {
  if (!db) return null;
  const data = (await getDoc(doc(db, ...paths.user(user.uid)))).data();
  if (!data || !isRole(data.role) || !ENABLED_ROLES.includes(data.role)) return null;
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: typeof data.displayName === 'string' ? data.displayName : (user.email ?? 'User'),
    role: data.role,
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    position: readPosition(data),
    salary: readSalary(data),
    nameParts: readNameParts(data),
    advisory: typeof data.advisory === 'string' ? data.advisory : undefined,
    designation: Array.isArray(data.designation) ? data.designation.filter((item): item is string => typeof item === 'string') : [],
  };
}

let freshSignIn = false;

export async function login(email: string, password: string) {
  if (!auth) throw new Error('Firebase is not configured.');
  freshSignIn = true;
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  } catch (error) {
    freshSignIn = false;
    throw error;
  }
}

/**
 * True once after a password sign-in. Firebase also restores sessions on every
 * page load, and those restorations must not be audited as new logins.
 */
export function consumeFreshSignIn() {
  const value = freshSignIn;
  freshSignIn = false;
  return value;
}

export async function logout() {
  if (auth) await signOut(auth);
}
