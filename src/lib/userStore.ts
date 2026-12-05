import {
  Timestamp, collectionGroup, doc, onSnapshot, serverTimestamp, setDoc,
  type DocumentData, type Unsubscribe,
} from 'firebase/firestore';
import {
  DASHBOARD_RECENT_COUNTS, DEFAULT_PREFERENCES, LEAVE_PAGE_SIZES, LEAVE_STATUS_FILTERS,
  type PortalPreferences, type SessionActivity,
} from '../features/auth/types';
import { db } from './firebase';
import { USER_DOCS, USER_SUBCOLLECTIONS, ownerUid, paths } from './firestorePaths';

/*
 * Per-user state that lives under users/{uid} (layout in FIRESTORE.md):
 * - preferences/portal: only the owner reads and writes it.
 * - activity/session: the owner stamps it with server time; admins read it.
 * Timestamps here are server timestamps, which firestore.rules checks against
 * request.time, so a wrong client clock cannot change them.
 */

function firestore() {
  if (!db) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
  return db;
}

type OnError = (error: Error) => void;

function pick<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

const millis = (value: unknown) => (value instanceof Timestamp ? value.toMillis() : 0);

/** Missing or invalid fields fall back to the defaults, so older documents keep working. */
function toPreferences(data: DocumentData | undefined): PortalPreferences {
  return {
    leaveStatusFilter: pick(data?.leaveStatusFilter, LEAVE_STATUS_FILTERS, DEFAULT_PREFERENCES.leaveStatusFilter),
    leavePageSize: pick(data?.leavePageSize, LEAVE_PAGE_SIZES, DEFAULT_PREFERENCES.leavePageSize),
    dashboardRecentCount: pick(data?.dashboardRecentCount, DASHBOARD_RECENT_COUNTS, DEFAULT_PREFERENCES.dashboardRecentCount),
  };
}

function toSession(data: DocumentData | undefined): SessionActivity {
  return { lastLoginAt: millis(data?.lastLoginAt), lastSeenAt: millis(data?.lastSeenAt) };
}

/* ---- preferences ---- */

export function watchPreferences(uid: string, next: (item: PortalPreferences) => void, error: OnError): Unsubscribe {
  return onSnapshot(doc(firestore(), ...paths.preferences(uid)), (snapshot) => next(toPreferences(snapshot.data())), error);
}

export async function savePreferences(uid: string, preferences: PortalPreferences) {
  const clean = toPreferences(preferences);
  await setDoc(doc(firestore(), ...paths.preferences(uid)), { ...clean, updatedAt: serverTimestamp() });
}

/* ---- session activity ---- */

/** Stamps the signed-in user's own session. `signedIn` also records a new login. */
export async function touchSession(uid: string, signedIn: boolean) {
  const now = serverTimestamp();
  await setDoc(doc(firestore(), ...paths.session(uid)), signedIn ? { lastLoginAt: now, lastSeenAt: now } : { lastSeenAt: now }, { merge: true });
}

/** Admins only: every user's session stamps, keyed by uid. */
export function watchSessions(next: (items: Map<string, SessionActivity>) => void, error: OnError): Unsubscribe {
  return onSnapshot(collectionGroup(firestore(), USER_SUBCOLLECTIONS.activity), (snapshot) => {
    const sessions = new Map<string, SessionActivity>();
    for (const item of snapshot.docs) {
      const uid = ownerUid(item.ref);
      if (uid && item.id === USER_DOCS.activity) sessions.set(uid, toSession(item.data({ serverTimestamps: 'estimate' })));
    }
    next(sessions);
  }, error);
}
