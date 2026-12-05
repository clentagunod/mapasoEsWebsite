import {
  hasVacationLeave, MONTHLY_CREDIT,
  type ChargeTo, type LeaveApplication, type LeaveCardEntry, type LeaveGroup, type LeaveProfile, type LeaveType, type SignatoryKey,
} from '../features/leave/types';

/* Pure leave calculations. Dates are ISO `YYYY-MM-DD` strings in local time. */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

export const round2 = (value: number) => Math.round(value * 100) / 100;

export function parseDay(value: string): Date | null {
  const match = ISO_DAY.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.getMonth() === Number(match[2]) - 1 ? date : null;
}

export const toDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export const today = () => toDay(new Date());

/** "January 5, 2026", or the input unchanged when it is not a date. */
export function formatDay(value: string): string {
  const date = parseDay(value);
  return date ? `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}` : value;
}

export function formatRange(from: string, to: string): string {
  if (!from) return '';
  return to && to !== from ? `${formatDay(from)} – ${formatDay(to)}` : formatDay(from);
}

/** Adds months and keeps the day inside the target month (Jan 31 + 1 month = Feb 28/29). */
function addMonths(date: Date, months: number): Date {
  const target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/** Weekdays from `from` to `to`, both included. Holidays are not known, so admins may adjust the result. */
export function countWorkdays(from: string, to: string): number {
  const start = parseDay(from);
  const end = parseDay(to);
  if (!start || !end || end < start) return 0;
  let count = 0;
  for (const day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
    const weekday = day.getDay();
    if (weekday !== 0 && weekday !== 6) count++;
  }
  return count;
}

/** Leave balance a type is normally charged to. Teachers have no Vacation Leave balance. */
export function defaultChargeTo(type: LeaveType, group: LeaveGroup): ChargeTo {
  if (type === 'Sick Leave') return 'SL';
  if ((type === 'Vacation Leave' || type === 'Mandatory/Forced Leave') && hasVacationLeave(group)) return 'VL';
  return 'None';
}

/** Leaves longer than this go to the next approving level (FORM 6 "> 30 Days" sheets). */
export const LONG_LEAVE_DAYS = 30;

export interface SignatoryChain {
  /** 7.A Certification of leave credits */
  certify: SignatoryKey;
  /** 7.B Recommendation */
  recommend: SignatoryKey;
  /** 7.C / 7.D Approved for / Disapproved due to */
  approve: SignatoryKey;
}

/** Who signs the form, following the FORM 6 sheets for each group. */
export function signatoryChain(group: LeaveGroup, days: number): SignatoryChain {
  const long = days > LONG_LEAVE_DAYS;
  if (group === 'ao') return { certify: 'divisionAo4', recommend: 'schoolHead', approve: 'divisionAo5' };
  if (group === 'school_head') {
    return long
      ? { certify: 'divisionAo5', recommend: 'asds', approve: 'sds' }
      : { certify: 'divisionAo5', recommend: 'districtHead', approve: 'asds' };
  }
  return { certify: 'schoolAo', recommend: 'schoolHead', approve: long ? 'asds' : 'districtHead' };
}

export function defaultLeaveProfile(uid: string): LeaveProfile {
  return {
    uid, group: 'teacher', creditAsOf: '', vlBegin: 0, slBegin: 0, accrual: 'none',
    vlYear: 0, slYear: 0, serviceCredits: [], updatedAt: 0, updatedBy: '',
  };
}

export type LedgerSource = 'start' | 'monthly' | 'yearly' | 'service' | 'manual' | 'leave';

export interface LedgerRow {
  date: string;
  period: string;
  particulars: string;
  vlEarned: number;
  vlUsed: number;
  vlWithoutPay: number;
  vlBalance: number;
  slEarned: number;
  slUsed: number;
  slWithoutPay: number;
  slBalance: number;
  remarks: string;
  source: LedgerSource;
  /** Application id for leave rows, entry id for manual rows. */
  refId?: string;
}

interface LedgerOptions {
  /** Last date to include. Defaults to today. */
  upTo?: string;
  /** Leave the given application out, e.g. when certifying credits for it. */
  excludeId?: string;
}

type LedgerEvent =
  | { date: string; order: number; kind: 'monthly' | 'yearly' | 'service'; vl: number; sl: number; note: string }
  | { date: string; order: number; kind: 'manual'; entry: LeaveCardEntry }
  | { date: string; order: number; kind: 'leave'; application: LeaveApplication };

/**
 * The leave card: starting balance, credits earned, manual rows and approved
 * leaves, in date order with running balances. A leave that exceeds the
 * balance is split into days with pay and days without pay.
 */
export function buildLedger(
  profile: LeaveProfile,
  applications: LeaveApplication[],
  entries: LeaveCardEntry[],
  options: LedgerOptions = {},
): LedgerRow[] {
  const upTo = options.upTo ?? today();
  const start = profile.creditAsOf;
  const startDate = parseDay(start);
  const inRange = (date: string) => Boolean(parseDay(date)) && date <= upTo && (!start || date >= start);
  const events: LedgerEvent[] = [];

  if (startDate) {
    if (profile.accrual === 'monthly') {
      for (let month = 1; ; month++) {
        const date = toDay(addMonths(startDate, month));
        if (date > upTo) break;
        events.push({ date, order: 0, kind: 'monthly', vl: MONTHLY_CREDIT, sl: MONTHLY_CREDIT, note: '' });
      }
    } else if (profile.accrual === 'yearly') {
      const lastYear = Number(upTo.slice(0, 4));
      for (let year = startDate.getFullYear() + 1; year <= lastYear; year++) {
        events.push({ date: `${year}-01-01`, order: 0, kind: 'yearly', vl: profile.vlYear, sl: profile.slYear, note: '' });
      }
    }
  }
  for (const credit of profile.serviceCredits) {
    if (!inRange(credit.date) || !(credit.days > 0)) continue;
    events.push({
      date: credit.date, order: 1, kind: 'service',
      vl: credit.to === 'VL' ? credit.days : 0, sl: credit.to === 'SL' ? credit.days : 0, note: credit.reason,
    });
  }
  for (const entry of entries) {
    if (entry.staffUid === profile.uid && inRange(entry.date)) events.push({ date: entry.date, order: 2, kind: 'manual', entry });
  }
  for (const application of applications) {
    if (application.staffUid !== profile.uid || application.status !== 'Approved' || application.id === options.excludeId) continue;
    if (inRange(application.from)) events.push({ date: application.from, order: 3, kind: 'leave', application });
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

  let vl = profile.vlBegin;
  let sl = profile.slBegin;
  const blank = { vlEarned: 0, vlUsed: 0, vlWithoutPay: 0, slEarned: 0, slUsed: 0, slWithoutPay: 0, remarks: '' };
  const rows: LedgerRow[] = [{
    ...blank, date: start, period: start ? formatDay(start) : '', particulars: 'Balance forwarded',
    vlBalance: round2(vl), slBalance: round2(sl), source: 'start',
  }];

  for (const event of events) {
    if (event.kind === 'leave') {
      const { application } = event;
      const days = application.days;
      const row: LedgerRow = {
        ...blank, date: event.date, source: 'leave', refId: application.id,
        period: application.inclusiveDates || formatRange(application.from, application.to),
        particulars: application.type === 'Others' ? application.othersType || 'Others' : application.type,
        vlBalance: 0, slBalance: 0,
      };
      if (application.chargeTo === 'VL') {
        const withPay = Math.min(days, Math.max(vl, 0));
        vl -= withPay;
        row.vlUsed = round2(withPay); row.vlWithoutPay = round2(days - withPay);
      } else if (application.chargeTo === 'SL') {
        const withPay = Math.min(days, Math.max(sl, 0));
        sl -= withPay;
        row.slUsed = round2(withPay); row.slWithoutPay = round2(days - withPay);
      } else {
        row.remarks = `${days} day${days === 1 ? '' : 's'}, not charged to leave credits`;
      }
      rows.push({ ...row, vlBalance: round2(vl), slBalance: round2(sl) });
    } else if (event.kind === 'manual') {
      const { entry } = event;
      vl += entry.vlEarned - entry.vlUsed;
      sl += entry.slEarned - entry.slUsed;
      rows.push({
        date: entry.date, period: formatDay(entry.date), particulars: entry.particulars, source: 'manual', refId: entry.id,
        vlEarned: entry.vlEarned, vlUsed: entry.vlUsed, vlWithoutPay: entry.vlWithoutPay, vlBalance: round2(vl),
        slEarned: entry.slEarned, slUsed: entry.slUsed, slWithoutPay: entry.slWithoutPay, slBalance: round2(sl),
        remarks: entry.remarks,
      });
    } else {
      vl += event.vl;
      sl += event.sl;
      const date = parseDay(event.date);
      rows.push({
        ...blank, date: event.date, source: event.kind,
        period: event.kind === 'monthly' && date ? `${MONTHS[date.getMonth()].slice(0, 3)} ${date.getFullYear()}` : formatDay(event.date),
        particulars: event.kind === 'monthly' ? 'Monthly credit earned'
          : event.kind === 'yearly' ? 'Annual leave credit'
            : `Service credit${event.note ? `: ${event.note}` : ''}`,
        vlEarned: round2(event.vl), slEarned: round2(event.sl), vlBalance: round2(vl), slBalance: round2(sl),
      });
    }
  }
  return rows;
}

export interface Balances { vl: number; sl: number }

export function balancesAt(
  profile: LeaveProfile, applications: LeaveApplication[], entries: LeaveCardEntry[], options: LedgerOptions = {},
): Balances {
  const rows = buildLedger(profile, applications, entries, options);
  const last = rows[rows.length - 1];
  return { vl: last.vlBalance, sl: last.slBalance };
}

export interface CreditCertification {
  asOf: string;
  vl: { total: number; less: number; balance: number };
  sl: { total: number; less: number; balance: number };
}

/** 7.A figures: the balance before this application, the days it uses, and what remains. */
export function certifyCredits(
  application: LeaveApplication, profile: LeaveProfile, applications: LeaveApplication[], entries: LeaveCardEntry[],
): CreditCertification {
  const asOf = application.from || today();
  const before = balancesAt(profile, applications, entries, { upTo: asOf, excludeId: application.id });
  const lessVl = application.chargeTo === 'VL' ? application.days : 0;
  const lessSl = application.chargeTo === 'SL' ? application.days : 0;
  return {
    asOf,
    vl: { total: before.vl, less: lessVl, balance: round2(before.vl - lessVl) },
    sl: { total: before.sl, less: lessSl, balance: round2(before.sl - lessSl) },
  };
}
