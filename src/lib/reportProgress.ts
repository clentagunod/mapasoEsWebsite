import type { UserRole } from '../features/auth/types';
import type { DocumentFolder, SubmissionRecord } from './documentStore';
import { toDay } from './leaveCredits';

/*
 * Required School Reports: which employee has turned in which report for the
 * current period. A report is a School Reports folder marked `required`; an
 * employee has submitted it once they upload a file there on or after the
 * period start. Removed files don't count.
 */

/** submitted: on time. late: after the due date. pending: not yet, still before the due date. missing: not in, past due. */
export const REPORT_STATES = ['submitted', 'late', 'pending', 'missing'] as const;
export type ReportState = (typeof REPORT_STATES)[number];
export const REPORT_STATE_LABEL: Record<ReportState, string> = {
  submitted: 'Submitted', late: 'Late', pending: 'Pending', missing: 'Missing',
};

export interface ReportPerson { uid: string; displayName: string; role: UserRole; position?: string }

export interface ReportCell { folder: DocumentFolder; state: ReportState; submittedAt: number }

export interface PersonProgress { person: ReportPerson; cells: ReportCell[]; turnedIn: number; total: number }

export interface ReportSummary {
  folder: DocumentFolder;
  /** People who must submit this report. */
  expected: number;
  /** Submitted on time or late. */
  turnedIn: number;
  late: number;
}

export interface ReportProgress {
  reports: ReportSummary[];
  people: PersonProgress[];
  expected: number;
  turnedIn: number;
  late: number;
  /** turnedIn / expected, 0–1; 0 when nothing is expected. */
  rate: number;
}

/** Required School Reports folders, soonest due first (no due date last), then by name. */
export function requiredReports(folders: DocumentFolder[]): DocumentFolder[] {
  return folders
    .filter((folder) => folder.kind === 'school-reports' && folder.required)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || a.name.localeCompare(b.name));
}

/** Teachers-only reports skip school admins; developers never submit reports. */
export function mustSubmit(folder: DocumentFolder, person: Pick<ReportPerson, 'role'>): boolean {
  if (person.role === 'developer') return false;
  return (folder.requiredFor ?? 'teachers') === 'all' || person.role === 'teacher';
}

/** The state of one person's report on `today` (ISO day). */
export function reportState(folder: DocumentFolder, uid: string, submissions: SubmissionRecord[], today: string): Omit<ReportCell, 'folder'> {
  let first = 0;
  for (const item of submissions) {
    if (item.deletedAt || item.folderId !== folder.id || item.submittedBy !== uid) continue;
    if (folder.periodStart && toDay(new Date(item.submittedAt)) < folder.periodStart) continue;
    if (!first || item.submittedAt < first) first = item.submittedAt;
  }
  if (first) return { state: folder.dueDate && toDay(new Date(first)) > folder.dueDate ? 'late' : 'submitted', submittedAt: first };
  return { state: folder.dueDate && today > folder.dueDate ? 'missing' : 'pending', submittedAt: 0 };
}

const turnedIn = (state: ReportState) => state === 'submitted' || state === 'late';

/**
 * Progress of `people` on every required report. Pass only people who still
 * work at the school; the caller decides that from their employment status.
 */
export function reportProgress(
  folders: DocumentFolder[], people: ReportPerson[], submissions: SubmissionRecord[], today: string,
): ReportProgress {
  const reports = requiredReports(folders);
  const rows: PersonProgress[] = people.map((person) => {
    const cells = reports.filter((folder) => mustSubmit(folder, person))
      .map((folder) => ({ folder, ...reportState(folder, person.uid, submissions, today) }));
    return { person, cells, turnedIn: cells.filter((cell) => turnedIn(cell.state)).length, total: cells.length };
  }).filter((row) => row.total > 0);

  const summaries: ReportSummary[] = reports.map((folder) => {
    const cells = rows.flatMap((row) => row.cells.filter((cell) => cell.folder.id === folder.id));
    return {
      folder, expected: cells.length,
      turnedIn: cells.filter((cell) => turnedIn(cell.state)).length,
      late: cells.filter((cell) => cell.state === 'late').length,
    };
  });
  const expected = summaries.reduce((sum, item) => sum + item.expected, 0);
  const done = summaries.reduce((sum, item) => sum + item.turnedIn, 0);
  return {
    reports: summaries, people: rows, expected, turnedIn: done,
    late: summaries.reduce((sum, item) => sum + item.late, 0),
    rate: expected ? done / expected : 0,
  };
}

/** Whole percent for display, e.g. 0.666 → "67%". */
export const percent = (value: number) => `${Math.round(value * 100)}%`;
