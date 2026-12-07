import { collection, doc, onSnapshot, setDoc, type DocumentData, type Unsubscribe } from 'firebase/firestore';
import { EMPLOYMENT_STATUSES, defaultPersonnel, type PersonnelRecord } from '../features/personnel/types';
import { db } from './firebase';
import { COLLECTIONS, paths } from './firestorePaths';

/*
 * personnel/{uid}: employment status of each staff account (layout in
 * FIRESTORE.md). Admins read and write every record; each person may read
 * their own. A missing record means Active.
 */

function firestore() {
  if (!db) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
  return db;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function toRecord(uid: string, data: DocumentData | undefined): PersonnelRecord {
  const blank = defaultPersonnel(uid);
  if (!data) return blank;
  return {
    uid,
    status: EMPLOYMENT_STATUSES.includes(data.status) ? data.status : blank.status,
    effectiveDate: text(data.effectiveDate), note: text(data.note),
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0, updatedBy: text(data.updatedBy),
  };
}

/** Admins only: every saved record, keyed by uid. Accounts missing from the map are Active. */
export function watchPersonnel(next: (records: Map<string, PersonnelRecord>) => void, error: (error: Error) => void): Unsubscribe {
  return onSnapshot(collection(firestore(), COLLECTIONS.personnel), (snapshot) => {
    next(new Map(snapshot.docs.map((item) => [item.id, toRecord(item.id, item.data())])));
  }, error);
}

/** Looks up a status, defaulting to Active. */
export const personnelOf = (records: Map<string, PersonnelRecord>, uid: string) => records.get(uid) ?? defaultPersonnel(uid);

export async function savePersonnel(record: PersonnelRecord, actorUid: string) {
  const { uid, ...fields } = record;
  await setDoc(doc(firestore(), ...paths.personnel(uid)), {
    status: fields.status, effectiveDate: fields.effectiveDate, note: fields.note.trim().slice(0, 300),
    updatedAt: Date.now(), updatedBy: actorUid,
  });
}
