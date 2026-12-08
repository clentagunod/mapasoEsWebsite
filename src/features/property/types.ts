/**
 * Semi-expendable property, one item per row of the RPCSP register
 * (ENTRY_DATA sheet of properties.xlsx). Keep these lists in sync with the
 * enums in firestore.rules.
 */

/** "Transferred/Donated" in the register: where the item came from. */
export const PROPERTY_SOURCES = [
  'Central Office', 'Regional Office', 'Division Office', 'District Office', 'NLC', 'PLGU', 'LGU', 'BLGU', 'MOOE', 'PTA',
  'Classroom Project', 'Others',
] as const;
export type PropertySource = (typeof PROPERTY_SOURCES)[number];

export const PROPERTY_CONDITIONS = ['Serviceable', 'Needs Repair', 'Unserviceable'] as const;
export type PropertyCondition = (typeof PROPERTY_CONDITIONS)[number];

/**
 * issued: with an accountable person. available: in the custodian's stock.
 * returned: back with the custodian, waiting for disposal or transfer. disposed: off the books.
 */
export const PROPERTY_STATUSES = ['issued', 'available', 'returned', 'disposed'] as const;
export type PropertyStatus = (typeof PROPERTY_STATUSES)[number];
export const propertyStatusLabel: Record<PropertyStatus, string> = {
  issued: 'Issued', available: 'In stock', returned: 'Returned', disposed: 'Disposed',
};

/** Why an item came back to the custodian. Decides the next step. */
export const RETURN_PURPOSES = ['disposal', 'transfer'] as const;
export type ReturnPurpose = (typeof RETURN_PURPOSES)[number];

/** How an item left the books: the lines of the Certificate of Inspection on the WMR (Appendix 65). */
export const DISPOSAL_METHODS = ['Destroyed', 'Sold at private sale', 'Sold at public auction', 'Transferred without cost'] as const;
export type DisposalMethod = (typeof DISPOSAL_METHODS)[number];
/** Sales go in the WMR's Record of Sales with an official receipt. */
export const isSale = (method: DisposalMethod | '') => method === 'Sold at private sale' || method === 'Sold at public auction';

/** Transfer Type on the Property Transfer Report (PTR, Appendix 76). */
export const TRANSFER_TYPES = ['Donation', 'Reassignment', 'Relocate', 'Others'] as const;
export type TransferType = (typeof TRANSFER_TYPES)[number];

export const PROPERTY_EVENTS = ['created', 'imported', 'issued', 'edited', 'returned', 'transferred', 'disposed'] as const;
export type PropertyEventType = (typeof PROPERTY_EVENTS)[number];

/** Most history entries an item keeps. The oldest are dropped first; firestore.rules enforces the cap. */
export const PROPERTY_HISTORY_LIMIT = 200;

export interface Holder { name: string; position: string }

/** One line in an item's timeline. */
export interface PropertyEvent {
  id: string;
  type: PropertyEventType;
  /** Day the act took place (ISO), when known. */
  date: string;
  /** When it was recorded, epoch ms. */
  at: number;
  /** The admin who recorded it. */
  by: string;
  byName: string;
  from: string;
  to: string;
  note: string;
}

export interface PropertyReturn { date: string; quantity: number; holder: string; reason: string }
export interface PropertyReissue { date: string; quantity: number; holder: string }
export interface PropertyDisposal {
  date: string;
  method: DisposalMethod | '';
  /** Agency or entity receiving an item transferred without cost. */
  transferredTo: string;
  appraisedValue: number;
  /** Official receipt of a sale. */
  orNo: string;
  orDate: string;
  amount: number;
}
/** The last transfer, as printed on the PTR. Kept as recorded so a reprint matches the original. */
export interface PropertyTransfer {
  ptrNo: string;
  date: string;
  type: TransferType | '';
  /** What "Others (Specify)" stands for. */
  typeOther: string;
  reason: string;
  /** Released/Issued by: who the item came from. */
  from: Holder;
  /** Received by: the new accountable person. */
  to: Holder;
  condition: PropertyCondition | '';
}
export interface PropertyDocuments { ris: string; ics: string; par: string }

export interface PropertyItem {
  id: string;
  /** Semi-Expendable Property No., e.g. MES-128522-0001. */
  propertyNo: string;
  /** ICS/RRSP No. Usually the same as the property number. */
  icsNo: string;
  serialNo: string;
  /** Date acquired (ISO day) or ''. */
  acquiredOn: string;
  article: string;
  propertyType: string;
  description: string;
  usefulLife: string;
  source: PropertySource | '';
  condition: PropertyCondition;
  quantity: number;
  unit: string;
  unitCost: number;
  holder: Holder;
  /**
   * Staff account of the current holder, or '' for offices and unlinked names. Lets that
   * teacher read the item (firestore.rules). Matched from holder.name; see propertyHolders.ts.
   */
  holderUid: string;
  issuedOn: string;
  status: PropertyStatus;
  returnPurpose: ReturnPurpose | '';
  returned: PropertyReturn;
  /** Staff account that returned the item, or ''. That teacher can read it while it is returned or disposed. */
  returnedByUid: string;
  reissued: PropertyReissue;
  disposedQuantity: number;
  disposal: PropertyDisposal;
  transfer: PropertyTransfer;
  remarks: string;
  documents: PropertyDocuments;
  history: PropertyEvent[];
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
}

/** What the add/edit form and the importer produce. */
export type PropertyDraft = Omit<PropertyItem, 'id' | 'history' | 'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy'>;

/** Names printed on the RIS, ICS, WMR and register. Stored at settings/property. */
export interface PropertySettings {
  entityName: string;
  fundCluster: string;
  division: string;
  office: string;
  /** Purpose line on the RIS. */
  risPurpose: string;
  /** Place of Storage on the WMR. */
  storagePlace: string;
  custodian: Holder;
  schoolHead: Holder;
  updatedAt: number;
  updatedBy: string;
}

export const emptyHolder = (): Holder => ({ name: '', position: '' });

export const emptyTransfer = (): PropertyTransfer => ({
  ptrNo: '', date: '', type: '', typeOther: '', reason: '', from: emptyHolder(), to: emptyHolder(), condition: '',
});

/** The transfer type as printed, e.g. "Others: Retirement". */
export const transferTypeText = (transfer: PropertyTransfer) =>
  transfer.type === 'Others' && transfer.typeOther ? `Others: ${transfer.typeOther}` : transfer.type;

/** The disposal as one phrase, e.g. "Transferred without cost to DepEd Division Office". */
export function disposalText(disposal: PropertyDisposal) {
  if (disposal.method === 'Transferred without cost' && disposal.transferredTo) return `${disposal.method} to ${disposal.transferredTo}`;
  return disposal.method;
}

export function blankPropertyDraft(): PropertyDraft {
  return {
    propertyNo: '', icsNo: '', serialNo: '', acquiredOn: '', article: '', propertyType: '', description: '', usefulLife: '',
    source: '', condition: 'Serviceable', quantity: 1, unit: 'UNIT', unitCost: 0, holder: emptyHolder(), holderUid: '', issuedOn: '',
    status: 'available', returnPurpose: '',
    returned: { date: '', quantity: 0, holder: '', reason: '' }, returnedByUid: '',
    reissued: { date: '', quantity: 0, holder: '' },
    disposedQuantity: 0,
    disposal: { date: '', method: '', transferredTo: '', appraisedValue: 0, orNo: '', orDate: '', amount: 0 },
    transfer: emptyTransfer(),
    remarks: '', documents: { ris: '', ics: '', par: '' },
  };
}
