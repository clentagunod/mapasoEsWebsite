import {
  addDoc, collection, collectionGroup, deleteDoc, doc, onSnapshot, query, setDoc, updateDoc, where,
  type DocumentData, type Unsubscribe,
} from 'firebase/firestore';
import {
  ACCRUAL_MODES, CHARGE_TO, COMMUTATION, LEAVE_GROUPS, LEAVE_STATUSES, LEAVE_TYPES, LEAVE_WHERE, OTHER_PURPOSES,
  SICK_WHERE, SIGNATORY_KEYS, STUDY_TYPES,
  type LeaveApplication, type LeaveApplicationDraft, type LeaveCardEntry, type LeaveCardEntryDraft, type LeaveProfile,
  type LeaveSignatories, type LeaveStatus, type ServiceCredit, type Signatory,
} from '../features/leave/types';
import { db } from './firebase';
import { COLLECTIONS, USER_DOCS, USER_SUBCOLLECTIONS, ownerUid, paths } from './firestorePaths';
import { defaultLeaveProfile } from './leaveCredits';
import { guessNameParts, type NameParts } from './personName';

/*
 * Firestore access for Leave Management (layout in FIRESTORE.md):
 * - leaveApplications/{id}: shared queue. Staff queries must filter by staffUid.
 * - users/{uid}/leaveCard/settings: per-staff leave card setup.
 * - users/{uid}/leaveCardEntries/{id}: rows an admin adds by hand.
 * - settings/leaveForm: signatories printed on the form.
 * The owner of leave card data comes from its path, never from a stored field.
 */

const APPLICATIONS = COLLECTIONS.leaveApplications;

function firestore() {
  if (!db) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
  return db;
}

/* ---- reading: every field gets a safe value even if a document is incomplete ---- */

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function toNameParts(value: unknown, fallbackName: string): NameParts {
  const parts = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  // Applications filed before full middle names were kept have only the initial.
  const result = {
    firstName: text(parts.firstName), middleName: text(parts.middleName), middleInitial: text(parts.middleInitial), lastName: text(parts.lastName),
  };
  return result.firstName || result.lastName ? result : guessNameParts(fallbackName);
}

function toApplication(id: string, data: DocumentData): LeaveApplication {
  return {
    id, staffUid: text(data.staffUid), staffName: text(data.staffName),
    staffNameParts: toNameParts(data.staffNameParts, text(data.staffName)), group: pick(data.group, LEAVE_GROUPS, 'teacher'),
    position: text(data.position), salary: text(data.salary), type: pick(data.type, LEAVE_TYPES, 'Others'),
    othersType: text(data.othersType), chargeTo: pick(data.chargeTo, CHARGE_TO, 'None'),
    dateFiled: text(data.dateFiled), from: text(data.from), to: text(data.to), days: num(data.days),
    inclusiveDates: text(data.inclusiveDates), where: pick(data.where, LEAVE_WHERE, ''), place: text(data.place),
    sickWhere: pick(data.sickWhere, SICK_WHERE, ''), illness: text(data.illness), womenIllness: text(data.womenIllness),
    studyType: pick(data.studyType, STUDY_TYPES, ''), otherPurpose: pick(data.otherPurpose, OTHER_PURPOSES, ''),
    commutation: pick(data.commutation, COMMUTATION, ''), remarks: text(data.remarks),
    status: pick(data.status, LEAVE_STATUSES, 'Pending'), payDays: text(data.payDays), noPayDays: text(data.noPayDays),
    otherDays: text(data.otherDays), disapprovalReason: text(data.disapprovalReason), actionDate: text(data.actionDate),
    actionBy: text(data.actionBy), createdBy: text(data.createdBy), createdAt: num(data.createdAt), updatedAt: num(data.updatedAt),
  };
}

function toServiceCredits(value: unknown): ServiceCredit[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object').map((item) => ({
    id: text(item.id), date: text(item.date), days: num(item.days), to: item.to === 'SL' ? 'SL' : 'VL', reason: text(item.reason),
  }));
}

function toProfile(uid: string, data: DocumentData): LeaveProfile {
  return {
    uid, group: pick(data.group, LEAVE_GROUPS, 'teacher'), creditAsOf: text(data.creditAsOf),
    vlBegin: num(data.vlBegin), slBegin: num(data.slBegin), accrual: pick(data.accrual, ACCRUAL_MODES, 'none'),
    vlYear: num(data.vlYear), slYear: num(data.slYear), serviceCredits: toServiceCredits(data.serviceCredits),
    updatedAt: num(data.updatedAt), updatedBy: text(data.updatedBy),
  };
}

function toEntry(id: string, staffUid: string, data: DocumentData): LeaveCardEntry {
  return {
    id, staffUid, date: text(data.date), particulars: text(data.particulars),
    vlEarned: num(data.vlEarned), vlUsed: num(data.vlUsed), vlWithoutPay: num(data.vlWithoutPay),
    slEarned: num(data.slEarned), slUsed: num(data.slUsed), slWithoutPay: num(data.slWithoutPay),
    remarks: text(data.remarks), createdBy: text(data.createdBy), createdAt: num(data.createdAt),
  };
}

const blankSignatory = (): Signatory => ({ name: '', position: '' });

export function emptySignatories(headerPlace = ''): LeaveSignatories {
  return {
    headerPlace, updatedAt: 0, updatedBy: '',
    schoolAo: blankSignatory(), schoolHead: blankSignatory(), districtHead: blankSignatory(),
    divisionAo4: blankSignatory(), divisionAo5: blankSignatory(), asds: blankSignatory(), sds: blankSignatory(),
  };
}

function toSignatories(data: DocumentData | undefined): LeaveSignatories {
  const result = emptySignatories(text(data?.headerPlace));
  result.updatedAt = num(data?.updatedAt);
  result.updatedBy = text(data?.updatedBy);
  for (const key of SIGNATORY_KEYS) {
    const value = data?.[key] as Record<string, unknown> | undefined;
    result[key] = { name: text(value?.name), position: text(value?.position) };
  }
  return result;
}

/* ---- watchers ---- */

type OnError = (error: Error) => void;

/** All applications for admins; only `staffUid`'s for everyone else. */
export function watchLeaveApplications(next: (items: LeaveApplication[]) => void, error: OnError, staffUid?: string): Unsubscribe {
  const source = staffUid
    ? query(collection(firestore(), APPLICATIONS), where('staffUid', '==', staffUid))
    : collection(firestore(), APPLICATIONS);
  return onSnapshot(source, (snapshot) => next(snapshot.docs.map((item) => toApplication(item.id, item.data()))), error);
}

/** Every stored leave card setup, for admins. Staff without one get the default. */
export function watchLeaveProfiles(next: (items: LeaveProfile[]) => void, error: OnError): Unsubscribe {
  return onSnapshot(collectionGroup(firestore(), USER_SUBCOLLECTIONS.leaveCard), (snapshot) => next(snapshot.docs
    .filter((item) => item.id === USER_DOCS.leaveCard && ownerUid(item.ref))
    .map((item) => toProfile(ownerUid(item.ref), item.data()))), error);
}

/** One staff member's leave card setup, or the default when none is stored yet. */
export function watchLeaveProfile(uid: string, next: (item: LeaveProfile) => void, error: OnError): Unsubscribe {
  return onSnapshot(
    doc(firestore(), ...paths.leaveCard(uid)),
    (snapshot) => next(snapshot.exists() ? toProfile(uid, snapshot.data()) : defaultLeaveProfile(uid)),
    error,
  );
}

/** Every staff member's rows for admins; only `staffUid`'s otherwise. */
export function watchLeaveCardEntries(next: (items: LeaveCardEntry[]) => void, error: OnError, staffUid?: string): Unsubscribe {
  const source = staffUid
    ? collection(firestore(), ...paths.leaveCardEntries(staffUid))
    : collectionGroup(firestore(), USER_SUBCOLLECTIONS.leaveCardEntries);
  return onSnapshot(source, (snapshot) => next(snapshot.docs
    .filter((item) => ownerUid(item.ref))
    .map((item) => toEntry(item.id, ownerUid(item.ref), item.data()))), error);
}

export function watchSignatories(next: (item: LeaveSignatories) => void, error: OnError): Unsubscribe {
  return onSnapshot(doc(firestore(), ...paths.leaveFormSettings()), (snapshot) => next(toSignatories(snapshot.data())), error);
}

/* ---- writes (the rules decide who may do what) ---- */

export async function createLeaveApplication(draft: LeaveApplicationDraft, createdBy: string): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(collection(firestore(), APPLICATIONS), { ...draft, createdBy, createdAt: now, updatedAt: now });
  return ref.id;
}

/** Admins only. Keeps the owner and creation fields. */
export async function updateLeaveApplication(application: LeaveApplication) {
  const { id, ...fields } = application;
  await setDoc(doc(firestore(), APPLICATIONS, id), { ...fields, updatedAt: Date.now() });
}

/** Admins only. */
export async function setLeaveStatus(
  application: LeaveApplication, status: LeaveStatus, action: { actionBy: string; actionDate: string; disapprovalReason?: string },
) {
  await updateDoc(doc(firestore(), APPLICATIONS, application.id), {
    status, actionBy: action.actionBy, actionDate: action.actionDate,
    disapprovalReason: status === 'Disapproved' ? action.disapprovalReason ?? '' : '', updatedAt: Date.now(),
  });
}

/** The applicant may cancel their own pending application. */
export async function cancelLeaveApplication(id: string) {
  await updateDoc(doc(firestore(), APPLICATIONS, id), { status: 'Cancelled', updatedAt: Date.now() });
}

export async function deleteLeaveApplication(id: string) {
  await deleteDoc(doc(firestore(), APPLICATIONS, id));
}

/** Admins only. Saved at users/{uid}/leaveCard/settings. */
export async function saveLeaveProfile(profile: LeaveProfile, updatedBy: string) {
  const { uid, ...fields } = profile;
  await setDoc(doc(firestore(), ...paths.leaveCard(uid)), { ...fields, updatedAt: Date.now(), updatedBy });
}

/** Admins only. The row is stored under the staff member it belongs to. */
export async function createLeaveCardEntry(draft: LeaveCardEntryDraft, createdBy: string): Promise<string> {
  const { staffUid, ...fields } = draft;
  const ref = await addDoc(collection(firestore(), ...paths.leaveCardEntries(staffUid)), { ...fields, createdBy, createdAt: Date.now() });
  return ref.id;
}

/** Admins only. A row never moves to another staff member. */
export async function updateLeaveCardEntry(entry: LeaveCardEntry) {
  const { id, staffUid, ...fields } = entry;
  await setDoc(doc(firestore(), ...paths.leaveCardEntries(staffUid), id), fields);
}

export async function deleteLeaveCardEntry(entry: Pick<LeaveCardEntry, 'id' | 'staffUid'>) {
  await deleteDoc(doc(firestore(), ...paths.leaveCardEntries(entry.staffUid), entry.id));
}

export async function saveSignatories(signatories: LeaveSignatories, updatedBy: string) {
  await setDoc(doc(firestore(), ...paths.leaveFormSettings()), { ...signatories, updatedAt: Date.now(), updatedBy });
}
