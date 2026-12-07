import { propertyStatusLabel, type PropertyItem } from '../features/property/types';

/*
 * Smart search for the property register.
 *
 * - Every word must match somewhere: `projector bugani`.
 * - "Quoted phrases" match as one term: `"wall fan"`.
 * - field:value narrows a term to one field: `officer:corotan condition:repair`.
 * - A leading minus excludes: `-disposed`, `-type:appliances`.
 * - Numbers ignore dashes and spaces, so `0121` and `128522 0121` find MES-128522-0121.
 */

type Field = 'no' | 'serial' | 'article' | 'type' | 'desc' | 'officer' | 'source' | 'condition' | 'status' | 'remarks';

const ALIASES: Record<string, Field> = {
  no: 'no', number: 'no', property: 'no', ics: 'no',
  serial: 'serial', sn: 'serial',
  article: 'article',
  type: 'type',
  desc: 'desc', description: 'desc', item: 'desc', brand: 'desc', model: 'desc',
  officer: 'officer', office: 'officer', holder: 'officer', person: 'officer', position: 'officer',
  source: 'source', from: 'source', donated: 'source', transferred: 'source',
  condition: 'condition',
  status: 'status',
  remarks: 'remarks', note: 'remarks',
};

/** Field names people can type before a colon, for the search hint. */
export const SEARCH_FIELDS = ['no', 'serial', 'article', 'type', 'desc', 'officer', 'source', 'condition', 'status'] as const;

interface Term { field: Field | null; value: string; compact: string; exclude: boolean }

const normalize = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();
const compact = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Splits a query into terms. Unknown `x:` prefixes are searched as plain text. */
export function parseSearch(query: string): Term[] {
  const terms: Term[] = [];
  const pattern = /(-?)(?:([a-z]+):)?(?:"([^"]*)"?|(\S+))/gi;
  for (const match of query.matchAll(pattern)) {
    const [, minus, prefix, quoted, bare] = match;
    const field = prefix ? ALIASES[prefix.toLowerCase()] ?? null : null;
    // An unknown prefix stays part of the word, e.g. "dcp:29".
    const raw = prefix && !field ? `${prefix}:${quoted ?? bare ?? ''}` : quoted ?? bare ?? '';
    const value = normalize(raw);
    if (!value) continue;
    terms.push({ field, value, compact: compact(value), exclude: minus === '-' });
  }
  return terms;
}

function fieldValues(item: PropertyItem, field: Field): string[] {
  switch (field) {
    case 'no': return [item.propertyNo, item.icsNo];
    case 'serial': return [item.serialNo];
    case 'article': return [item.article];
    case 'type': return [item.propertyType];
    case 'desc': return [item.description];
    case 'officer': return [item.holder.name, item.holder.position, item.returned.holder];
    case 'source': return [item.source];
    case 'condition': return [item.condition];
    case 'status': return [propertyStatusLabel[item.status], item.status];
    case 'remarks': return [item.remarks];
  }
}

const ALL_FIELDS: Field[] = ['no', 'serial', 'article', 'type', 'desc', 'officer', 'source', 'condition', 'status', 'remarks'];

function termMatches(item: PropertyItem, term: Term): boolean {
  const values = (term.field ? fieldValues(item, term.field) : ALL_FIELDS.flatMap((field) => fieldValues(item, field)))
    .filter(Boolean);
  return values.some((value) => normalize(value).includes(term.value)
    // Compare without punctuation only for terms with digits, so "fan" doesn't match "f-an" by accident.
    || (/\d/.test(term.compact) && term.compact.length > 0 && compact(value).includes(term.compact)));
}

export function matchesSearch(item: PropertyItem, terms: Term[]): boolean {
  return terms.every((term) => termMatches(item, term) !== term.exclude);
}

/* ---- dropdown filters ---- */

export interface PropertyFilters {
  article: string;
  propertyType: string;
  description: string;
  source: string;
  condition: string;
  officer: string;
  status: string;
}

export const emptyFilters = (): PropertyFilters => ({
  article: '', propertyType: '', description: '', source: '', condition: '', officer: '', status: '',
});

/** The value an item is filtered by. Text is compared trimmed and case-insensitively. */
export function filterValue(item: PropertyItem, key: keyof PropertyFilters): string {
  switch (key) {
    // A return clears the holder and keeps the name in returned.holder, so returned
    // (and later disposed) items stay listed under the last accountable officer.
    case 'officer': return item.holder.name || (item.status === 'returned' || item.status === 'disposed' ? item.returned.holder : '');
    case 'status': return item.status;
    default: return item[key];
  }
}

export const sameText = (a: string, b: string) => normalize(a) === normalize(b);

export function matchesFilters(item: PropertyItem, filters: PropertyFilters): boolean {
  return (Object.keys(filters) as (keyof PropertyFilters)[])
    .every((key) => !filters[key] || sameText(filterValue(item, key), filters[key]));
}

/** Distinct values for a dropdown, ignoring case and stray spaces, sorted. */
export function filterOptions(items: PropertyItem[], key: keyof PropertyFilters): string[] {
  const seen = new Map<string, string>();
  for (const item of items) {
    const value = filterValue(item, key).trim();
    if (value && !seen.has(normalize(value))) seen.set(normalize(value), value);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

/* ---- property numbers ---- */

/** Prefix from the school name and ID, e.g. "MES-128522-" for Mapaso Elementary School. */
export function propertyNoPrefix(schoolName: string, schoolId: string): string {
  const initials = schoolName.split(/\s+/).filter(Boolean).map((word) => word[0]!.toUpperCase()).join('');
  return `${initials}-${schoolId}-`;
}

/** The next free number after the highest one in use with the same prefix, padded to four digits. */
export function nextPropertyNo(items: Pick<PropertyItem, 'propertyNo'>[], prefix: string): string {
  let highest = 0;
  for (const item of items) {
    if (!item.propertyNo.toUpperCase().startsWith(prefix.toUpperCase())) continue;
    const value = Number(item.propertyNo.slice(prefix.length));
    if (Number.isInteger(value) && value > highest) highest = value;
  }
  return `${prefix}${String(highest + 1).padStart(4, '0')}`;
}

/** Property numbers compared without case, spaces or dashes, to spot duplicates. */
export const propertyKey = (value: string) => compact(value);

/** Sorts by property number, numerically where the numbers differ. */
export const byPropertyNo = (a: PropertyItem, b: PropertyItem) =>
  a.propertyNo.localeCompare(b.propertyNo, undefined, { numeric: true, sensitivity: 'base' });
