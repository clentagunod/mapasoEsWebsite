/*
 * The single source of truth for Firestore paths. See FIRESTORE.md for the
 * layout, ownership and who may write each part. firestore.rules uses the same
 * names, so change both together.
 *
 * Subcollection names under users/{uid} are unique in the database, so admins
 * can read everyone's copies with an unfiltered collection-group query.
 */

export const COLLECTIONS = {
  /** App-wide configuration, one document per area. */
  settings: 'settings',
  /** Identity and role. Written by gscripts/AuditLog.gs. */
  users: 'users',
  documentSections: 'documentSections',
  documentFolders: 'documentFolders',
  documentSubmissions: 'documentSubmissions',
  /** Shared queue of CS Form 6 applications across all staff. */
  leaveApplications: 'leaveApplications',
  /** Semi-expendable property register. Admins only. */
  propertyItems: 'propertyItems',
  /** Employment status per staff account, keyed by uid. Admins write; the owner may read. */
  personnel: 'personnel',
} as const;

/** Subcollections of users/{uid}. */
export const USER_SUBCOLLECTIONS = {
  preferences: 'preferences',
  activity: 'activity',
  leaveCard: 'leaveCard',
  leaveCardEntries: 'leaveCardEntries',
} as const;

/** Fixed document IDs. */
export const SETTINGS_DOCS = { leaveForm: 'leaveForm', property: 'property' } as const;
export const USER_DOCS = { preferences: 'portal', activity: 'session', leaveCard: 'settings' } as const;

/** Path segments, ready to spread into `doc(db, ...)` / `collection(db, ...)`. */
export const paths = {
  user: (uid: string) => [COLLECTIONS.users, uid] as const,
  preferences: (uid: string) => [COLLECTIONS.users, uid, USER_SUBCOLLECTIONS.preferences, USER_DOCS.preferences] as const,
  session: (uid: string) => [COLLECTIONS.users, uid, USER_SUBCOLLECTIONS.activity, USER_DOCS.activity] as const,
  leaveCard: (uid: string) => [COLLECTIONS.users, uid, USER_SUBCOLLECTIONS.leaveCard, USER_DOCS.leaveCard] as const,
  leaveCardEntries: (uid: string) => [COLLECTIONS.users, uid, USER_SUBCOLLECTIONS.leaveCardEntries] as const,
  leaveFormSettings: () => [COLLECTIONS.settings, SETTINGS_DOCS.leaveForm] as const,
  propertySettings: () => [COLLECTIONS.settings, SETTINGS_DOCS.property] as const,
  personnel: (uid: string) => [COLLECTIONS.personnel, uid] as const,
};

/** The owner uid of a document stored under users/{uid}/…, read from its path. */
export function ownerUid(ref: { parent: { parent: { id: string } | null } }): string {
  return ref.parent.parent?.id ?? '';
}
