import type { LeaveApplication, LeaveCardEntry } from '../../../features/leave/types';
import { recordAuditEvent, type AuditAction } from '../../../lib/auditService';
import { leaveTypeText } from './shared';

/*
 * Audit entries for Leave Management. Only these fields reach the audit sheet;
 * illness, place, remarks, reasons and salary stay in Firestore only.
 * AuditLog.gs filters the same fields again on its side.
 */

const applicationSummary = (application: LeaveApplication) => ({
  staffName: application.staffName, leaveType: leaveTypeText(application),
  from: application.from, to: application.to, days: application.days, status: application.status,
  group: application.group, chargeTo: application.chargeTo,
});

/** Fire-and-forget, like the other audit calls: a logging outage never blocks leave work. */
export function auditLeave(action: AuditAction, application: LeaveApplication, previous?: LeaveApplication) {
  void recordAuditEvent(action, {
    sheet: 'leaveApplications', recordId: application.id,
    oldValue: previous ? applicationSummary(previous) : undefined,
    newValue: action === 'LEAVE_DELETE' ? { status: 'deleted' } : applicationSummary(application),
  });
}

const entrySummary = (entry: Pick<LeaveCardEntry, 'date' | 'particulars'>, staffName: string) => ({
  staffName, date: entry.date, particulars: entry.particulars,
});

export function auditCardEntry(
  action: 'LEAVE_CARD_ADD' | 'LEAVE_CARD_UPDATE' | 'LEAVE_CARD_DELETE',
  id: string, entry: Pick<LeaveCardEntry, 'date' | 'particulars'>, staffName: string, previous?: Pick<LeaveCardEntry, 'date' | 'particulars'>,
) {
  void recordAuditEvent(action, {
    sheet: 'leaveCardEntries', recordId: id,
    oldValue: previous ? entrySummary(previous, staffName) : undefined,
    newValue: action === 'LEAVE_CARD_DELETE' ? { status: 'deleted' } : entrySummary(entry, staffName),
  });
}
