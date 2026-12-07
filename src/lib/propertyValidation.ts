import type { PropertyDraft, PropertyItem } from '../features/property/types';
import { parseDay } from './leaveCredits';
import type { ImportRow } from './propertyExcel';
import { propertyKey } from './propertySearch';

/*
 * Checks a property form before it is saved. firestore.rules checks the same
 * limits again; these messages explain them to the admin.
 */

const trim = (value: string, max: number) => value.replace(/\s+/g, ' ').trim().slice(0, max);

/** Trims every text field to what firestore.rules accepts. */
export function cleanDraft(draft: PropertyDraft): PropertyDraft {
  return {
    ...draft,
    propertyNo: trim(draft.propertyNo, 60), icsNo: trim(draft.icsNo, 60), serialNo: trim(draft.serialNo, 80),
    article: trim(draft.article, 120), propertyType: trim(draft.propertyType, 120), description: trim(draft.description, 300),
    usefulLife: trim(draft.usefulLife, 40), unit: trim(draft.unit, 20) || 'UNIT', remarks: draft.remarks.trim().slice(0, 500),
    holder: { name: trim(draft.holder.name, 120), position: trim(draft.holder.position, 120) },
    documents: { ris: trim(draft.documents.ris, 60), ics: trim(draft.documents.ics, 60), par: trim(draft.documents.par, 60) },
  };
}

export const isOptionalDay = (value: string) => !value || Boolean(parseDay(value));

/** The first problem with the form, or '' when it can be saved. */
export function draftProblem(draft: PropertyDraft, items: PropertyItem[], editingId?: string): string {
  if (!draft.propertyNo) return 'Enter the property number.';
  const key = propertyKey(draft.propertyNo);
  const clash = items.find((item) => item.id !== editingId && propertyKey(item.propertyNo) === key);
  if (clash) return `${clash.propertyNo} is already used by ${clash.article || 'another item'}.`;
  if (!draft.article) return 'Enter the article, e.g. "Printer".';
  if (!Number.isInteger(draft.quantity) || draft.quantity < 1 || draft.quantity > 100000) return 'Quantity must be a whole number from 1.';
  if (!Number.isFinite(draft.unitCost) || draft.unitCost < 0 || draft.unitCost > 1000000000) return 'Enter a valid amount, or 0 when unknown.';
  if (!isOptionalDay(draft.acquiredOn) || !isOptionalDay(draft.issuedOn)) return 'Check the dates.';
  return '';
}

export interface ImportPlan {
  /** Rows to save. */
  fresh: { row: number; draft: PropertyDraft }[];
  /** Rows whose property number is already in the register or earlier in the file. Skipped. */
  duplicates: { row: number; propertyNo: string; inFile: boolean }[];
  invalid: ImportRow[];
  warnings: { row: number; message: string }[];
}

/** Sorts imported rows into new, duplicate and invalid. Existing items are never overwritten. */
export function planImport(rows: ImportRow[], items: PropertyItem[]): ImportPlan {
  const existing = new Set(items.map((item) => propertyKey(item.propertyNo)));
  const seen = new Set<string>();
  const plan: ImportPlan = { fresh: [], duplicates: [], invalid: [], warnings: [] };
  for (const row of rows) {
    plan.warnings.push(...row.warnings.map((message) => ({ row: row.row, message })));
    if (!row.draft) { plan.invalid.push(row); continue; }
    const key = propertyKey(row.draft.propertyNo);
    if (existing.has(key) || seen.has(key)) {
      plan.duplicates.push({ row: row.row, propertyNo: row.draft.propertyNo, inFile: !existing.has(key) });
      continue;
    }
    seen.add(key);
    plan.fresh.push({ row: row.row, draft: row.draft });
  }
  return plan;
}
