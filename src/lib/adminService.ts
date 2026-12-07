import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { COLLECTIONS, paths } from './firestorePaths';
import type { UserRole } from '../features/auth/types';
import { callAppsScript } from './gasTransport';
import { composeFullName, type NameParts } from './personName';
import { readNameParts, readPosition, readSalary } from './userFields';

export interface ManagedUser {
  uid: string; email: string; displayName: string; role: UserRole; photoURL?: string;
  position?: string; salary?: string; advisory?: string; designation?: string[];
  /** Missing for accounts saved before names were split into parts. */
  nameParts?: NameParts;
}
/** What the add/edit user form edits. The full name is composed from the parts when sent. */
export interface UserInput extends NameParts {
  uid?: string; email: string; temporaryPassword?: string; photoURL?: string;
  role: UserRole; position?: string; salary?: string; advisory?: string; designation: string[];
}

function store() { if (!db) throw new Error('Firebase is not configured.'); return db; }
export async function listManagedUsers(): Promise<ManagedUser[]> {
  const snapshot = await getDocs(collection(store(), COLLECTIONS.users));
  return snapshot.docs.map((item) => {
    const value = item.data();
    return { uid: item.id, email: String(value.email || ''), displayName: String(value.displayName || value.username || ''), role: value.role as UserRole,
      photoURL: typeof value.photoURL === 'string' ? value.photoURL : undefined,
      position: readPosition(value), salary: readSalary(value), advisory: typeof value.advisory === 'string' ? value.advisory : undefined,
      designation: Array.isArray(value.designation) ? value.designation.filter((item): item is string => typeof item === 'string') : [],
      nameParts: readNameParts(value) };
  }).filter((user) => ['school_admin', 'teacher', 'developer'].includes(user.role));
}
export async function updateOwnUsername(uid: string, username: string) {
  await updateDoc(doc(store(), ...paths.user(uid)), { displayName: username.trim(), username: username.trim() });
}
/**
 * Creates, updates or deletes accounts through AuditLog.gs. User payloads also
 * carry the composed `username`, which older script deployments still read.
 */
export async function manageUser(action: 'createUser' | 'updateUser' | 'deleteUsers', input: UserInput | { userIds: string[] }) {
  const payload = 'userIds' in input ? input : { ...input, username: composeFullName(input) };
  const endpoint = import.meta.env.VITE_AUDIT_SCRIPT_URL as string | undefined;
  if (!endpoint) throw new Error('Set VITE_AUDIT_SCRIPT_URL to the deployed AuditLog Apps Script URL.');
  const user = auth?.currentUser;
  if (!user) throw new Error('Your session has expired. Sign in again.');
  const token = await user.getIdToken();
  const result = await callAppsScript<{ ok?: boolean; error?: string; data?: unknown }>(endpoint, { action, token, ...payload });
  if (!result.ok) throw new Error(result.error || 'The account service rejected the request.');
  return result.data;
}
