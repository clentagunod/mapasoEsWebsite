import {
  addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, query, updateDoc, where,
  type DocumentData, type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import { COLLECTIONS } from './firestorePaths';

export type DocumentKind = 'school-reports' | 'school-materials' | 'hr-matters';
export interface DocumentSection { id: string; kind: DocumentKind; title: string; createdAt: number }
export interface DocumentFolder {
  id: string; kind: DocumentKind; sectionId: string; name: string; color: string; driveLink: string;
  driveFolderId: string; namingPattern: string; acceptedTypes: string[]; createdAt: number;
  staffUid?: string;
  /** School Reports only: every expected employee must upload to this folder. */
  required?: boolean;
  /** Who must submit: teachers only, or every staff member. */
  requiredFor?: ReportAudience;
  /** Uploads count from this day (ISO) for the current period; '' counts every upload. */
  periodStart?: string;
  /** Last day to submit on time (ISO) or ''. */
  dueDate?: string;
}
export const REPORT_AUDIENCES = ['teachers', 'all'] as const;
export type ReportAudience = (typeof REPORT_AUDIENCES)[number];
export interface SubmissionRecord {
  id: string; kind: DocumentKind; sectionId: string; sectionTitle: string; folderId: string; folderName: string;
  fileId: string; fileName: string; mimeType: string; size: number; submittedBy: string; submittedByName: string; submittedAt: number;
  deletedAt?: number; deletedBy?: string; deletedByName?: string;
}

function firestore() {
  if (!db) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
  return db;
}

function rows<T>(snapshot: { docs: { id: string; data(): DocumentData }[] }, kind?: DocumentKind): T[] {
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as T)
    .filter((item) => !kind || (item as { kind?: DocumentKind }).kind === kind);
}

export function watchSections(kind: DocumentKind, next: (items: DocumentSection[]) => void, error: (error: Error) => void): Unsubscribe {
  return onSnapshot(collection(firestore(), COLLECTIONS.documentSections), (snapshot) => next(rows<DocumentSection>(snapshot, kind)), error);
}
export function watchFolders(kind: DocumentKind, next: (items: DocumentFolder[]) => void, error: (error: Error) => void, staffUid?: string): Unsubscribe {
  const constraints = kind === 'hr-matters' && staffUid ? [where('kind', '==', kind), where('staffUid', '==', staffUid)] : [where('kind', '==', kind)];
  return onSnapshot(query(collection(firestore(), COLLECTIONS.documentFolders), ...constraints), (snapshot) => next(rows<DocumentFolder>(snapshot)), error);
}
export function watchSubmissions(kind: DocumentKind, next: (items: SubmissionRecord[]) => void, error: (error: Error) => void): Unsubscribe {
  return onSnapshot(query(collection(firestore(), COLLECTIONS.documentSubmissions), where('kind', '==', kind)), (snapshot) => next(rows<SubmissionRecord>(snapshot)), error);
}
export async function createSection(kind: DocumentKind, title: string) {
  await addDoc(collection(firestore(), COLLECTIONS.documentSections), { kind, title: title.trim(), createdAt: Date.now() });
}
export async function renameSection(id: string, title: string) {
  await updateDoc(doc(firestore(), COLLECTIONS.documentSections, id), { title: title.trim() });
}
export async function removeSection(section: DocumentSection, folders: DocumentFolder[]) {
  const store = firestore();
  await Promise.all(folders.filter((folder) => folder.sectionId === section.id).map((folder) => deleteDoc(doc(store, COLLECTIONS.documentFolders, folder.id))));
  await deleteDoc(doc(store, COLLECTIONS.documentSections, section.id));
}
export async function createFolder(folder: Omit<DocumentFolder, 'id' | 'createdAt'>) {
  await addDoc(collection(firestore(), COLLECTIONS.documentFolders), { ...folder, name: folder.name.trim(), createdAt: Date.now() });
}
export async function updateFolder(folder: DocumentFolder) {
  const { id, ...fields } = folder;
  await updateDoc(doc(firestore(), COLLECTIONS.documentFolders, id), fields);
}
export async function removeFolder(folder: DocumentFolder) {
  await deleteDoc(doc(firestore(), COLLECTIONS.documentFolders, folder.id));
}
export async function recordSubmission(record: Omit<SubmissionRecord, 'id'>) {
  await addDoc(collection(firestore(), COLLECTIONS.documentSubmissions), record);
}
export async function markSubmissionRecordsDeleted(fileId: string, kind: DocumentKind, deletedBy: string, deletedByName: string) {
  const matches = await getDocs(query(collection(firestore(), COLLECTIONS.documentSubmissions), where('fileId', '==', fileId)));
  const matching = matches.docs.filter((item) => item.data().kind === kind && !item.data().deletedAt);
  await Promise.all(matching.map((item) => updateDoc(doc(firestore(), COLLECTIONS.documentSubmissions, item.id), {
    deletedAt: Date.now(), deletedBy, deletedByName,
  })));
  return matching.length;
}
