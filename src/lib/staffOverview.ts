import type { LeaveApplication } from '../features/leave/types';
import { EMPLOYMENT_STATUSES, isWorking, type EmploymentStatus, type PersonnelRecord } from '../features/personnel/types';
import { personnelOf } from './personnelStore';

/*
 * Dashboard counts for administrators: staff by employment status, who is on
 * leave today, and how many applications wait for action.
 */

export function statusCounts(uids: string[], records: Map<string, PersonnelRecord>): Record<EmploymentStatus, number> {
  const counts = Object.fromEntries(EMPLOYMENT_STATUSES.map((status) => [status, 0])) as Record<EmploymentStatus, number>;
  for (const uid of uids) counts[personnelOf(records, uid).status]++;
  return counts;
}

/** Uids of people who still work at the school. */
export const workingUids = (uids: string[], records: Map<string, PersonnelRecord>) =>
  new Set(uids.filter((uid) => isWorking(personnelOf(records, uid).status)));

export interface OnLeaveEntry { uid: string; name: string; from: string; to: string }
export interface OnLeaveGroup { type: string; people: OnLeaveEntry[] }

/** The leave type as listed, with "Others" replaced by what was written, e.g. "CTO". */
const typeLabel = (item: LeaveApplication) => (item.type === 'Others' ? item.othersType.trim() || 'Others' : item.type);

/**
 * Approved leave covering `today`, grouped by type (largest group first). Only
 * people in `working` count, so leave of someone who has since resigned is left out.
 */
export function onLeaveToday(applications: LeaveApplication[], today: string, working?: Set<string>) {
  const groups = new Map<string, OnLeaveEntry[]>();
  const people = new Set<string>();
  for (const item of applications) {
    if (item.status !== 'Approved' || item.from > today || item.to < today) continue;
    if (working && !working.has(item.staffUid)) continue;
    const type = typeLabel(item);
    groups.set(type, [...(groups.get(type) ?? []), { uid: item.staffUid, name: item.staffName, from: item.from, to: item.to }]);
    people.add(item.staffUid);
  }
  const byType: OnLeaveGroup[] = [...groups.entries()]
    .map(([type, entries]) => ({ type, people: entries.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => b.people.length - a.people.length || a.type.localeCompare(b.type));
  return { total: people.size, byType };
}

export const pendingLeaveCount = (applications: LeaveApplication[]) =>
  applications.filter((item) => item.status === 'Pending').length;
