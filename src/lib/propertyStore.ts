import {
  addDoc, collection, doc, onSnapshot, query, setDoc, where, writeBatch, type DocumentData, type Unsubscribe,
} from 'firebase/firestore';
import {
  DISPOSAL_METHODS, PROPERTY_CONDITIONS, PROPERTY_EVENTS, PROPERTY_HISTORY_LIMIT, PROPERTY_SOURCES, PROPERTY_STATUSES,
  RETURN_PURPOSES, TRANSFER_TYPES,
  disposalText,
  type Holder, type PropertyCondition, type PropertyDisposal, type PropertyDraft, type PropertyEvent,
  type PropertyEventType, type PropertyItem, type PropertySettings, type PropertyStatus, type PropertyTransfer,
} from '../features/property/types';
import { db } from './firebase';
import { COLLECTIONS, paths } from './firestorePaths';
import type { LinkChange } from './propertyHolders';
import { randomUUID } from './randomId';

/*
 * Firestore access for the Property Custodian (layout in FIRESTORE.md):
 * - propertyItems/{id}: one register row each, with its timeline in `history`.
 * - settings/property: names printed on the RIS, ICS, WMR and export.
 * Administrators read and write both. A teacher reads only the items linked to their
 * account through holderUid / returnedByUid; firestore.rules enforces it.
 */

const ITEMS = COLLECTIONS.propertyItems;
/** Writes per batch. Firestore allows 500; staying lower keeps each request small. */
const BATCH_SIZE = 200;

function firestore() {
  if (!db) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
  return db;
}

/* ---- reading: every field gets a safe value even if a document is incomplete ---- */

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const record = (value: unknown) => (value && typeof value === 'object' ? value as Record<string, unknown> : {});
function pick<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

const toHolder = (value: unknown): Holder => {
  const data = record(value);
  return { name: text(data.name), position: text(data.position) };
};

function toEvent(value: unknown): PropertyEvent {
  const data = record(value);
  return {
    id: text(data.id), type: pick(data.type, PROPERTY_EVENTS, 'edited'), date: text(data.date), at: num(data.at),
    by: text(data.by), byName: text(data.byName), from: text(data.from), to: text(data.to), note: text(data.note),
  };
}

function toItem(id: string, data: DocumentData): PropertyItem {
  const returned = record(data.returned);
  const reissued = record(data.reissued);
  const disposal = record(data.disposal);
  const transfer = record(data.transfer);
  const documents = record(data.documents);
  return {
    id, propertyNo: text(data.propertyNo), icsNo: text(data.icsNo), serialNo: text(data.serialNo),
    acquiredOn: text(data.acquiredOn), article: text(data.article), propertyType: text(data.propertyType),
    description: text(data.description), usefulLife: text(data.usefulLife),
    source: pick(data.source, ['', ...PROPERTY_SOURCES] as const, ''),
    condition: pick(data.condition, PROPERTY_CONDITIONS, 'Serviceable'),
    quantity: num(data.quantity) || 1, unit: text(data.unit) || 'UNIT', unitCost: num(data.unitCost),
    holder: toHolder(data.holder), holderUid: text(data.holderUid), issuedOn: text(data.issuedOn),
    status: pick(data.status, PROPERTY_STATUSES, 'available'),
    returnPurpose: pick(data.returnPurpose, ['', ...RETURN_PURPOSES] as const, ''),
    returned: { date: text(returned.date), quantity: num(returned.quantity), holder: text(returned.holder), reason: text(returned.reason) },
    returnedByUid: text(data.returnedByUid),
    reissued: { date: text(reissued.date), quantity: num(reissued.quantity), holder: text(reissued.holder) },
    disposedQuantity: num(data.disposedQuantity),
    disposal: {
      date: text(disposal.date), method: pick(disposal.method, ['', ...DISPOSAL_METHODS] as const, ''),
      transferredTo: text(disposal.transferredTo), appraisedValue: num(disposal.appraisedValue), orNo: text(disposal.orNo),
      orDate: text(disposal.orDate), amount: num(disposal.amount),
    },
    transfer: {
      ptrNo: text(transfer.ptrNo), date: text(transfer.date), type: pick(transfer.type, ['', ...TRANSFER_TYPES] as const, ''),
      typeOther: text(transfer.typeOther), reason: text(transfer.reason), from: toHolder(transfer.from), to: toHolder(transfer.to),
      condition: pick(transfer.condition, ['', ...PROPERTY_CONDITIONS] as const, ''),
    },
    remarks: text(data.remarks),
    documents: { ris: text(documents.ris), ics: text(documents.ics), par: text(documents.par) },
    history: Array.isArray(data.history) ? data.history.map(toEvent) : [],
    createdAt: num(data.createdAt), createdBy: text(data.createdBy), updatedAt: num(data.updatedAt), updatedBy: text(data.updatedBy),
  };
}

export function emptyPropertySettings(): PropertySettings {
  return {
    entityName: '', fundCluster: '', division: '', office: '', risPurpose: 'For instruction.', storagePlace: '',
    custodian: { name: '', position: '' }, schoolHead: { name: '', position: '' }, updatedAt: 0, updatedBy: '',
  };
}

function toSettings(data: DocumentData | undefined): PropertySettings {
  const blank = emptyPropertySettings();
  if (!data) return blank;
  return {
    entityName: text(data.entityName), fundCluster: text(data.fundCluster), division: text(data.division),
    office: text(data.office), risPurpose: typeof data.risPurpose === 'string' ? data.risPurpose : blank.risPurpose,
    storagePlace: text(data.storagePlace),
    custodian: toHolder(data.custodian), schoolHead: toHolder(data.schoolHead),
    updatedAt: num(data.updatedAt), updatedBy: text(data.updatedBy),
  };
}

/* ---- watchers ---- */

type OnError = (error: Error) => void;

export function watchPropertyItems(next: (items: PropertyItem[]) => void, error: OnError): Unsubscribe {
  return onSnapshot(collection(firestore(), ITEMS), (snapshot) => next(snapshot.docs.map((item) => toItem(item.id, item.data()))), error);
}

/**
 * A teacher's own items: issued to them, plus those they returned that are still returned or
 * disposed. Two queries, because the rules must be able to prove each one; merged here.
 */
export function watchOwnPropertyItems(uid: string, next: (items: PropertyItem[]) => void, error: OnError): Unsubscribe {
  const items = collection(firestore(), ITEMS);
  let held: PropertyItem[] | null = null;
  let returned: PropertyItem[] | null = null;
  const emit = () => {
    if (!held || !returned) return;
    const byId = new Map([...returned, ...held].map((item) => [item.id, item]));
    next([...byId.values()]);
  };
  const toItems = (docs: { id: string; data: () => DocumentData }[]) => docs.map((item) => toItem(item.id, item.data()));
  const stops = [
    onSnapshot(query(items, where('holderUid', '==', uid)), (snapshot) => { held = toItems(snapshot.docs); emit(); }, error),
    onSnapshot(
      query(items, where('returnedByUid', '==', uid), where('status', 'in', ['returned', 'disposed'])),
      (snapshot) => { returned = toItems(snapshot.docs); emit(); },
      error,
    ),
  ];
  return () => stops.forEach((stop) => stop());
}

/** `exists` is false until an admin saves the settings once. */
export function watchPropertySettings(next: (settings: PropertySettings, exists: boolean) => void, error: OnError): Unsubscribe {
  return onSnapshot(doc(firestore(), ...paths.propertySettings()), (snapshot) => next(toSettings(snapshot.data()), snapshot.exists()), error);
}

/* ---- history ---- */

export interface PropertyActor { uid: string; displayName: string }

export function propertyEvent(
  type: PropertyEventType, actor: PropertyActor, fields: Partial<Pick<PropertyEvent, 'date' | 'from' | 'to' | 'note'>> = {},
): PropertyEvent {
  return {
    id: randomUUID(), type, at: Date.now(), by: actor.uid, byName: actor.displayName,
    date: fields.date ?? '', from: fields.from ?? '', to: fields.to ?? '', note: fields.note ?? '',
  };
}

/** Adds events, dropping the oldest once the item reaches the history cap. */
const appendHistory = (history: PropertyEvent[], ...events: PropertyEvent[]) =>
  [...history, ...events].slice(-PROPERTY_HISTORY_LIMIT);

/** The status an item gets from who holds it, unless it is returned or disposed. */
export const statusForHolder = (holder: Holder): PropertyStatus => (holder.name.trim() ? 'issued' : 'available');

/** The events that describe a new item: where it came from and, if issued, to whom. */
export function openingEvents(draft: PropertyDraft, actor: PropertyActor, type: 'created' | 'imported'): PropertyEvent[] {
  const events = [propertyEvent(type, actor, {
    date: draft.acquiredOn,
    from: draft.source,
    note: type === 'imported' ? 'Imported from the property register file' : 'Added to the register',
  })];
  if (draft.holder.name) {
    events.push(propertyEvent('issued', actor, { date: draft.issuedOn, to: draft.holder.name, note: draft.holder.position }));
  }
  if (draft.returned.date || draft.returned.quantity) {
    events.push(propertyEvent('returned', actor, { date: draft.returned.date, from: draft.returned.holder, note: draft.returned.reason }));
  }
  if (draft.status === 'disposed') {
    events.push(propertyEvent('disposed', actor, { date: draft.disposal.date, note: `${draft.disposedQuantity} disposed` }));
  }
  return events;
}

/* ---- writes (the rules decide who may do what) ---- */

function stamp(actor: PropertyActor) {
  return { updatedAt: Date.now(), updatedBy: actor.uid };
}

export async function createPropertyItem(draft: PropertyDraft, actor: PropertyActor): Promise<string> {
  const now = Date.now();
  const ref = await addDoc(collection(firestore(), ITEMS), {
    ...draft, history: openingEvents(draft, actor, 'created'), createdAt: now, createdBy: actor.uid, ...stamp(actor),
  });
  return ref.id;
}

/** Saves the whole item with new history entries appended. Keeps the creation stamp. */
async function saveItem(item: PropertyItem, actor: PropertyActor, ...events: PropertyEvent[]) {
  const { id, ...fields } = item;
  await setDoc(doc(firestore(), ITEMS, id), { ...fields, history: appendHistory(item.history, ...events), ...stamp(actor) });
}

const FIELD_LABELS: Partial<Record<keyof PropertyDraft, string>> = {
  propertyNo: 'property number', icsNo: 'ICS/RRSP number', serialNo: 'serial number', acquiredOn: 'date acquired',
  article: 'article', propertyType: 'type', description: 'description', usefulLife: 'useful life', source: 'source',
  condition: 'condition', quantity: 'quantity', unit: 'unit', unitCost: 'amount', issuedOn: 'date issued',
  remarks: 'remarks',
};

/** Edits an item. A change of accountable person is logged as an issue; other changes as one edit entry. */
export async function updatePropertyItem(previous: PropertyItem, draft: PropertyDraft, actor: PropertyActor) {
  const events: PropertyEvent[] = [];
  const changed = (Object.keys(FIELD_LABELS) as (keyof PropertyDraft)[])
    .filter((key) => JSON.stringify(previous[key]) !== JSON.stringify(draft[key]))
    .map((key) => FIELD_LABELS[key]!);
  if (JSON.stringify(previous.documents) !== JSON.stringify(draft.documents)) changed.push('document numbers');
  if (changed.length) {
    const condition = previous.condition !== draft.condition ? { from: previous.condition, to: draft.condition } : {};
    events.push(propertyEvent('edited', actor, { ...condition, note: `Changed ${changed.join(', ')}` }));
  }
  if (previous.holder.name !== draft.holder.name || previous.holder.position !== draft.holder.position) {
    events.push(propertyEvent('issued', actor, { date: draft.issuedOn, from: previous.holder.name, to: draft.holder.name, note: draft.holder.position }));
  }
  await saveItem({ ...previous, ...draft }, actor, ...events);
}

export async function deletePropertyItems(ids: string[]) {
  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    const batch = writeBatch(firestore());
    for (const id of ids.slice(start, start + BATCH_SIZE)) batch.delete(doc(firestore(), ITEMS, id));
    await batch.commit();
  }
}

/** Adds many items. Reports progress after each batch. Returns how many were saved. */
export async function importPropertyItems(drafts: PropertyDraft[], actor: PropertyActor, onProgress?: (saved: number) => void) {
  let saved = 0;
  for (let start = 0; start < drafts.length; start += BATCH_SIZE) {
    const batch = writeBatch(firestore());
    const now = Date.now();
    for (const draft of drafts.slice(start, start + BATCH_SIZE)) {
      batch.set(doc(collection(firestore(), ITEMS)), {
        ...draft, history: openingEvents(draft, actor, 'imported'), createdAt: now, createdBy: actor.uid, ...stamp(actor),
      });
    }
    await batch.commit();
    saved = Math.min(drafts.length, start + BATCH_SIZE);
    onProgress?.(saved);
  }
  return saved;
}

/** "In case of return": the item goes back to the custodian, to be disposed of or transferred. */
export async function returnPropertyItem(
  item: PropertyItem,
  input: { date: string; quantity: number; purpose: 'disposal' | 'transfer'; reason: string; condition: PropertyCondition },
  actor: PropertyActor,
) {
  const event = propertyEvent('returned', actor, {
    date: input.date, from: item.holder.name, note: `For ${input.purpose}${input.reason ? `: ${input.reason}` : ''}`,
  });
  await saveItem({
    ...item, status: 'returned', returnPurpose: input.purpose, condition: input.condition,
    returned: { date: input.date, quantity: input.quantity, holder: item.holder.name, reason: input.reason },
    // The holder's account link moves to returnedByUid, so they keep seeing the item.
    returnedByUid: item.holderUid,
    holder: { name: '', position: '' }, holderUid: '',
  }, actor, event);
}

/** PTR details entered with a transfer; the date, receiver and condition come from the transfer itself. */
export type TransferReport = Pick<PropertyTransfer, 'ptrNo' | 'type' | 'typeOther' | 'reason' | 'from'>;

/**
 * Re-issues a returned or stocked item to a new accountable person. The property number stays.
 * A returned item also gets `report`, saved as its PTR record; issuing from stock keeps the last one.
 */
export async function transferPropertyItem(
  item: PropertyItem,
  input: { date: string; holder: Holder; holderUid: string; condition: PropertyCondition; note: string; report?: TransferReport },
  actor: PropertyActor,
) {
  const { report } = input;
  const event = propertyEvent('transferred', actor, {
    date: input.date, from: report?.from.name || item.returned.holder || item.holder.name, to: input.holder.name,
    note: [input.holder.position, report?.ptrNo && `PTR ${report.ptrNo}`, input.note].filter(Boolean).join(' · '),
  });
  await saveItem({
    ...item, status: 'issued', returnPurpose: '', condition: input.condition, holder: input.holder, holderUid: input.holderUid, issuedOn: input.date,
    reissued: { date: input.date, quantity: item.quantity, holder: input.holder.name },
    transfer: report ? { ...report, date: input.date, to: input.holder, condition: input.condition } : item.transfer,
  }, actor, event);
}

/** Records the disposal printed on the WMR. */
export async function disposePropertyItem(
  item: PropertyItem, input: { quantity: number; disposal: PropertyDisposal }, actor: PropertyActor,
) {
  const how = disposalText(input.disposal);
  const event = propertyEvent('disposed', actor, {
    date: input.disposal.date, from: item.returned.holder, note: `${input.quantity} disposed${how ? `: ${how.charAt(0).toLowerCase()}${how.slice(1)}` : ''}`,
  });
  await saveItem({
    ...item, status: 'disposed', returnPurpose: '', condition: 'Unserviceable', holder: { name: '', position: '' }, holderUid: '',
    disposedQuantity: input.quantity, disposal: input.disposal,
  }, actor, event);
}

/**
 * Saves account links worked out by planHolderLinks. Only the link fields and the
 * update stamp change, so no history entry is added. Reports progress after each batch.
 */
export async function savePropertyLinks(changes: LinkChange[], actor: PropertyActor, onProgress?: (saved: number) => void) {
  for (let start = 0; start < changes.length; start += BATCH_SIZE) {
    const batch = writeBatch(firestore());
    for (const change of changes.slice(start, start + BATCH_SIZE)) {
      batch.update(doc(firestore(), ITEMS, change.id), { holderUid: change.holderUid, returnedByUid: change.returnedByUid, ...stamp(actor) });
    }
    await batch.commit();
    onProgress?.(Math.min(changes.length, start + BATCH_SIZE));
  }
}

export async function savePropertySettings(settings: PropertySettings, actorUid: string) {
  await setDoc(doc(firestore(), ...paths.propertySettings()), { ...settings, updatedAt: Date.now(), updatedBy: actorUid });
}
