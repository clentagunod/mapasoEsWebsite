import { collection, doc, getDocs, updateDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { UserRole } from '../features/auth/types';
import { callAppsScript } from './gasTransport';

export interface ManagedUser {
  uid: string; email: string; displayName: string; role: UserRole; photoURL?: string;
  rank?: string; advisory?: string; designation?: string[];
}
export interface UserInput {
  uid?: string; username: string; email: string; temporaryPassword?: string; photoURL?: string;
  role: UserRole; rank?: string; advisory?: string; designation: string[];
}

function store() { if (!db) throw new Error('Firebase is not configured.'); return db; }
export async function listManagedUsers(): Promise<ManagedUser[]> {
  const snapshot = await getDocs(collection(store(), 'users'));
  return snapshot.docs.map((item) => {
    const value = item.data();
    return { uid: item.id, email: String(value.email || ''), displayName: String(value.displayName || value.username || ''), role: value.role as UserRole,
      photoURL: typeof value.photoURL === 'string' ? value.photoURL : undefined,
      rank: typeof value.rank === 'string' ? value.rank : undefined, advisory: typeof value.advisory === 'string' ? value.advisory : undefined,
      designation: Array.isArray(value.designation) ? value.designation.filter((text): text is string => typeof text === 'string') : [] };
  }).filter((user) => ['school_admin', 'teacher', 'developer'].includes(user.role));
}
export async function updateOwnUsername(uid: string, username: string) {
  await updateDoc(doc(store(), 'users', uid), { displayName: username.trim(), username: username.trim() });
}
export async function manageUser(action: 'createUser' | 'updateUser' | 'deleteUsers', payload: UserInput | { userIds: string[] }) {
  const endpoint = import.meta.env.VITE_AUDIT_SCRIPT_URL as string | undefined;
  if (!endpoint) throw new Error('Set VITE_AUDIT_SCRIPT_URL to the deployed AuditLog Apps Script URL.');
  const user = auth?.currentUser;
  if (!user) throw new Error('Your session has expired. Sign in again.');
  const token = await user.getIdToken();
  const result = await callAppsScript<{ ok?: boolean; error?: string; data?: unknown }>(endpoint, { action, token, ...payload });
  if (!result.ok) throw new Error(result.error || 'The account service rejected the request.');
  return result.data;
}
