import type { NameParts } from '../../lib/personName';

/**
 * Leave records follow CSC Form No. 6 (Revised 2020). Keep these lists in sync
 * with the enums in firestore.rules.
 */

/** Which version of the leave form and leave card a staff member uses. Set by an admin. */
export const LEAVE_GROUPS = ['teacher', 'ao', 'school_head'] as const;
export type LeaveGroup = (typeof LEAVE_GROUPS)[number];
export const leaveGroupLabel = (group: LeaveGroup) =>
  group === 'ao' ? 'Administrative Officer' : group === 'school_head' ? 'School Head' : 'Teacher';
/**
 * Best guess of the form from a job title, for staff without saved leave settings.
 * Administrative Officer, Aide or Assistant (also "AO II", "ADAS III") -> ao;
 * "Principal I", "School Head", "Head Teacher III" -> school_head; else teacher.
 */
export function groupFromPosition(position: string | undefined): LeaveGroup {
  const title = (position ?? '').toLowerCase().replace(/\s+/g, ' ');
  if (/\badmin(istrative)? (officer|aide|assistant)\b|^(ao|adas)\b/.test(title)) return 'ao';
  if (/\bprincipal\b|\bschool head\b|\bhead teacher\b/.test(title)) return 'school_head';
  return 'teacher';
}
/** Teachers earn Sick Leave only; the other groups keep Vacation and Sick Leave. */
export const hasVacationLeave = (group: LeaveGroup) => group !== 'teacher';

/** 6.A types in the order they appear on the form. */
export const LEAVE_TYPES = [
  'Vacation Leave', 'Mandatory/Forced Leave', 'Sick Leave', 'Maternity Leave', 'Paternity Leave',
  'Special Privilege Leave', 'Solo Parent Leave', 'Study Leave', '10-Day VAWC Leave', 'Rehabilitation Privilege',
  'Special Leave Benefits for Women', 'Special Emergency (Calamity) Leave', 'Wellness Leave', 'Others',
] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

/** Legal basis printed beside each type. Wellness Leave prints on the "Others" line. */
export const LEAVE_TYPE_BASIS: Record<LeaveType, string> = {
  'Vacation Leave': 'Sec. 51, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  'Mandatory/Forced Leave': 'Sec. 25, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  'Sick Leave': 'Sec. 43, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  'Maternity Leave': 'R.A. No. 11210 / IRR issued by CSC, DOLE and SSS',
  'Paternity Leave': 'R.A. No. 8187 / CSC MC No. 71, s. 1998, as amended',
  'Special Privilege Leave': 'Sec. 21, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  'Solo Parent Leave': 'RA No. 8972 / CSC MC No. 8, s. 2004',
  'Study Leave': 'Sec. 68, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  '10-Day VAWC Leave': 'RA No. 9262 / CSC MC No. 15, s. 2005',
  'Rehabilitation Privilege': 'Sec. 55, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
  'Special Leave Benefits for Women': 'RA No. 9710 / CSC MC No. 25, s. 2010',
  'Special Emergency (Calamity) Leave': 'CSC MC No. 2, s. 2012, as amended',
  'Wellness Leave': 'CSC MC No. 01, s. 2026',
  Others: '',
};

export const LEAVE_STATUSES = ['Pending', 'Approved', 'Disapproved', 'Cancelled'] as const;
export type LeaveStatus = (typeof LEAVE_STATUSES)[number];

export const CHARGE_TO = ['VL', 'SL', 'None'] as const;
export type ChargeTo = (typeof CHARGE_TO)[number];

export const LEAVE_WHERE = ['', 'Within the Philippines', 'Abroad'] as const;
export const SICK_WHERE = ['', 'In Hospital', 'Out Patient'] as const;
export const STUDY_TYPES = ['', "Completion of Master's Degree", 'BAR/Board Examination Review'] as const;
export const OTHER_PURPOSES = ['', 'Monetization of Leave Credits', 'Terminal Leave'] as const;
export const COMMUTATION = ['', 'Not Requested', 'Requested'] as const;

/** One CS Form 6 application. Dates are ISO `YYYY-MM-DD` strings. */
export interface LeaveApplication {
  id: string;
  staffUid: string;
  staffName: string;
  /** Name parts as of filing, printed in item 2 (Last, First, Middle). Guessed from staffName for older records. */
  staffNameParts: NameParts;
  /** The staff member's group when the leave was filed. It picks the form's signatories. */
  group: LeaveGroup;
  position: string;
  salary: string;
  type: LeaveType;
  /** Text for the "Others" line, e.g. CTO. */
  othersType: string;
  chargeTo: ChargeTo;
  dateFiled: string;
  from: string;
  to: string;
  days: number;
  /** Optional text for 6.C when the days are not one range, e.g. "12/02-04, 07/2026". */
  inclusiveDates: string;
  where: (typeof LEAVE_WHERE)[number];
  place: string;
  sickWhere: (typeof SICK_WHERE)[number];
  illness: string;
  womenIllness: string;
  studyType: (typeof STUDY_TYPES)[number];
  otherPurpose: (typeof OTHER_PURPOSES)[number];
  commutation: (typeof COMMUTATION)[number];
  remarks: string;
  status: LeaveStatus;
  /** 7.C, filled in by an admin. */
  payDays: string;
  noPayDays: string;
  otherDays: string;
  /** 7.B / 7.D reason when disapproved. */
  disapprovalReason: string;
  actionDate: string;
  actionBy: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}
export type LeaveApplicationDraft = Omit<LeaveApplication, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;

export const ACCRUAL_MODES = ['none', 'monthly', 'yearly'] as const;
export type AccrualMode = (typeof ACCRUAL_MODES)[number];

export interface ServiceCredit {
  id: string;
  date: string;
  days: number;
  to: 'VL' | 'SL';
  reason: string;
}

/** Per-staff leave setup, stored at users/{uid}/leaveCard/settings. Admins edit it. */
export interface LeaveProfile {
  uid: string;
  group: LeaveGroup;
  /** Starting balances apply from this date; earlier leaves are ignored. */
  creditAsOf: string;
  vlBegin: number;
  slBegin: number;
  /** monthly: 1.25 VL and 1.25 SL a month. yearly: fixed days every January 1. */
  accrual: AccrualMode;
  vlYear: number;
  slYear: number;
  serviceCredits: ServiceCredit[];
  updatedAt: number;
  updatedBy: string;
}
export const MONTHLY_CREDIT = 1.25;

/** A row an admin adds to a leave card by hand. Earned adds to the balance; used deducts. */
export interface LeaveCardEntry {
  id: string;
  /** Read from the path users/{staffUid}/leaveCardEntries/{id}; not stored in the document. */
  staffUid: string;
  date: string;
  particulars: string;
  vlEarned: number;
  vlUsed: number;
  vlWithoutPay: number;
  slEarned: number;
  slUsed: number;
  slWithoutPay: number;
  remarks: string;
  createdBy: string;
  createdAt: number;
}
export type LeaveCardEntryDraft = Omit<LeaveCardEntry, 'id' | 'createdBy' | 'createdAt'>;

export interface Signatory { name: string; position: string }
export const SIGNATORY_KEYS = ['schoolAo', 'schoolHead', 'districtHead', 'divisionAo4', 'divisionAo5', 'asds', 'sds'] as const;
export type SignatoryKey = (typeof SIGNATORY_KEYS)[number];
export const signatoryLabel: Record<SignatoryKey, string> = {
  schoolAo: 'School Administrative Officer',
  schoolHead: 'School Head',
  districtHead: 'District Coordinating Principal',
  divisionAo4: 'Division Administrative Officer IV',
  divisionAo5: 'Division Administrative Officer V',
  asds: 'Assistant Schools Division Superintendent',
  sds: 'Schools Division Superintendent',
};

/** Stored at settings/leaveForm. */
export interface LeaveSignatories extends Record<SignatoryKey, Signatory> {
  /** Third line of the form header, under "Department of Education". */
  headerPlace: string;
  updatedAt: number;
  updatedBy: string;
}
