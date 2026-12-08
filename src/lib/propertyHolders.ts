import type { PropertyItem } from '../features/property/types';
import { guessNameParts, type NameParts } from './personName';

/*
 * Links property holders, which the register keeps as typed names, to staff
 * accounts. The links (holderUid, returnedByUid) decide which items a teacher
 * may read; firestore.rules checks them.
 */

/** A staff account property can be issued to. */
export interface StaffAccount { uid: string; displayName: string; nameParts?: NameParts }

export type AccountMatch = { kind: 'one'; uid: string } | { kind: 'many' } | { kind: 'none' };

/** Names indexed every way the register may write them. `null` marks a name shared by two accounts. */
export type AccountIndex = Map<string, string | null>;

/** Letters and digits only, lowercase, single-spaced: "DELA CRUZ, JUAN D." -> "dela cruz juan d". */
export const nameKey = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * "Juan D. Dela Cruz", "Juan Dela Cruz", "Dela Cruz, Juan D." and "Dela Cruz, Juan", as keys,
 * plus "Juan Dizon Dela Cruz" and "Dela Cruz, Juan Dizon" when the full middle name is known.
 */
function accountKeys(account: StaffAccount): string[] {
  const { firstName, middleName, middleInitial, lastName } = account.nameParts ?? guessNameParts(account.displayName);
  const forms = [
    account.displayName,
    `${firstName} ${middleInitial} ${lastName}`, `${firstName} ${lastName}`,
    `${lastName} ${firstName} ${middleInitial}`, `${lastName} ${firstName}`,
    ...(middleName ? [`${firstName} ${middleName} ${lastName}`, `${lastName} ${firstName} ${middleName}`] : []),
  ];
  return [...new Set(forms.map(nameKey).filter(Boolean))];
}

export function indexAccounts(accounts: StaffAccount[]): AccountIndex {
  const index: AccountIndex = new Map();
  for (const account of accounts) {
    for (const key of accountKeys(account)) {
      const known = index.get(key);
      // A second account under the same key makes the key ambiguous.
      index.set(key, known === undefined || known === account.uid ? account.uid : null);
    }
  }
  return index;
}

export function matchAccount(index: AccountIndex, name: string): AccountMatch {
  const uid = index.get(nameKey(name));
  if (uid === undefined) return { kind: 'none' };
  return uid === null ? { kind: 'many' } : { kind: 'one', uid };
}

/**
 * The account to save with a holder name. An unchanged name keeps its link; a new name is
 * matched, or left unlinked when the accounts are not loaded or the match is not unique.
 */
export function resolveHolderUid(index: AccountIndex | null, name: string, previous: { name: string; uid: string }): string {
  if (!name.trim()) return '';
  if (previous.uid && nameKey(name) === nameKey(previous.name)) return previous.uid;
  if (!index) return '';
  const match = matchAccount(index, name);
  return match.kind === 'one' ? match.uid : '';
}

export interface LinkChange { id: string; holderUid: string; returnedByUid: string }
export interface NameCount { name: string; count: number }
export interface LinkPlan {
  /** Items whose links change. */
  changes: LinkChange[];
  /** Names with no account, and no link yet. Offices land here too. */
  unmatched: NameCount[];
  /** Names that fit more than one account; left as they are. */
  ambiguous: NameCount[];
}

function tally(counts: Map<string, NameCount>, name: string) {
  const key = nameKey(name);
  const entry = counts.get(key);
  if (entry) entry.count += 1; else counts.set(key, { name: name.trim(), count: 1 });
}

const sortedCounts = (counts: Map<string, NameCount>) =>
  [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

/**
 * Works out the links for every item. Conservative: a link changes only when the name
 * matches exactly one account, or is cleared when the item has no holder. An existing
 * link is kept when its name no longer matches (e.g. the account was renamed).
 */
export function planHolderLinks(items: PropertyItem[], accounts: StaffAccount[]): LinkPlan {
  const index = indexAccounts(accounts);
  const changes: LinkChange[] = [];
  const unmatched = new Map<string, NameCount>();
  const ambiguous = new Map<string, NameCount>();

  const linkFor = (name: string, current: string) => {
    if (!name.trim()) return current;
    const match = matchAccount(index, name);
    if (match.kind === 'one') return match.uid;
    if (match.kind === 'many') tally(ambiguous, name);
    else if (!current) tally(unmatched, name);
    return current;
  };

  for (const item of items) {
    const holderUid = item.holder.name.trim() ? linkFor(item.holder.name, item.holderUid) : '';
    // Only returned and disposed items are shown to the person who returned them.
    const returnedByUid = item.status === 'returned' || item.status === 'disposed'
      ? linkFor(item.returned.holder, item.returnedByUid)
      : item.returnedByUid;
    if (holderUid !== item.holderUid || returnedByUid !== item.returnedByUid) changes.push({ id: item.id, holderUid, returnedByUid });
  }
  return { changes, unmatched: sortedCounts(unmatched), ambiguous: sortedCounts(ambiguous) };
}
