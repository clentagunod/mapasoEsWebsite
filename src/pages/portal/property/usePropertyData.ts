import { useEffect, useMemo, useState } from 'react';
import { config } from '../../../config/config';
import type { PropertyItem, PropertySettings } from '../../../features/property/types';
import { listManagedUsers } from '../../../lib/adminService';
import { watchSignatories } from '../../../lib/leaveStore';
import { indexAccounts, matchAccount, nameKey, type AccountIndex, type StaffAccount } from '../../../lib/propertyHolders';
import { emptyPropertySettings, watchOwnPropertyItems, watchPropertyItems, watchPropertySettings } from '../../../lib/propertyStore';
import { schoolName } from '../../../lib/school';
import { errorText } from '../documents/shared';

/** An accountable person offered in the name suggestions: a staff account or a name already in the register. */
export interface PropertyPerson { uid: string; name: string; position: string }

/** Names compared ignoring case and extra spaces. */
const personKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * The known person with this name, if any. Capitals and punctuation are ignored, and with
 * the account index a staff member is found however the name is written: "DELA CRUZ, JUAN D."
 * finds Juan D. Dela Cruz. A name that fits two accounts finds no one.
 */
export const findPerson = (people: PropertyPerson[], name: string, accountIndex?: AccountIndex | null) => {
  const key = nameKey(name);
  if (!key) return undefined;
  const same = people.find((person) => nameKey(person.name) === key);
  if (same || !accountIndex) return same;
  const match = matchAccount(accountIndex, name);
  return match.kind === 'one' ? people.find((person) => person.uid === match.uid) : undefined;
};

/**
 * Staff accounts plus the offices and officers already in the register, so typing a
 * name can fill in the position. A staff account's position wins; otherwise the
 * position from the most recently saved item.
 */
function mergePeople(staff: PropertyPerson[], items: PropertyItem[]): PropertyPerson[] {
  const byKey = new Map<string, PropertyPerson>();
  for (const item of [...items].sort((a, b) => a.updatedAt - b.updatedAt)) {
    // The current holder last, so it beats the same name on the item's transfer record.
    for (const holder of [item.transfer.from, item.transfer.to, item.holder]) {
      const key = personKey(holder.name);
      const position = holder.position.trim();
      if (!key || (!position && byKey.has(key))) continue;
      byKey.set(key, { uid: `register:${key}`, name: holder.name.trim(), position });
    }
  }
  for (const person of staff) {
    const key = personKey(person.name);
    if (key) byKey.set(key, { ...person, position: person.position || byKey.get(key)?.position || '' });
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export interface PropertyData {
  items: PropertyItem[];
  /** Saved settings, or defaults from the leave signatories until an admin saves them. */
  settings: PropertySettings;
  settingsSaved: boolean;
  people: PropertyPerson[];
  /** Admins only: staff accounts by name, for linking holders; null until loaded (or for teachers). */
  accounts: StaffAccount[] | null;
  accountIndex: AccountIndex | null;
  loading: boolean;
  error: string;
}

/** Who is looking. Admins get the whole register; anyone else only the items linked to their account. */
export interface PropertyViewer { uid: string; isAdmin: boolean }

/**
 * Admins: the live register, print settings and the staff list.
 * Teachers: only their own items, as firestore.rules allow; nothing else is loaded.
 */
export function usePropertyData(viewer: PropertyViewer | null): PropertyData {
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [saved, setSaved] = useState<{ settings: PropertySettings; exists: boolean } | null>(null);
  const [fallback, setFallback] = useState<PropertySettings>(() => ({
    ...emptyPropertySettings(),
    entityName: schoolName.toUpperCase(),
    schoolHead: { name: config.schoolHead.name.toUpperCase(), position: 'SCHOOL HEAD' },
  }));
  const [accounts, setAccounts] = useState<StaffAccount[] | null>(null);
  const [staff, setStaff] = useState<PropertyPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const uid = viewer?.uid ?? '';
  const isAdmin = Boolean(viewer?.isAdmin);

  useEffect(() => {
    if (!uid) return;
    setLoading(true); setError('');
    const fail = (err: Error) => { setError(errorText(err, 'Could not load the property register.')); setLoading(false); };
    if (!isAdmin) {
      return watchOwnPropertyItems(uid, (next) => { setItems(next); setLoading(false); }, (err) => {
        setError(errorText(err, 'Could not load your property.')); setLoading(false);
      });
    }
    const stops = [
      watchPropertyItems((next) => { setItems(next); setLoading(false); }, fail),
      watchPropertySettings((settings, exists) => setSaved({ settings, exists }), fail),
      // Until property settings are saved, start from the leave form's school AO and school head.
      watchSignatories((signatories) => setFallback((current) => ({
        ...current,
        custodian: signatories.schoolAo.name ? signatories.schoolAo : current.custodian,
        schoolHead: signatories.schoolHead.name ? signatories.schoolHead : current.schoolHead,
      })), () => { /* The defaults stay as they are. */ }),
    ];
    listManagedUsers()
      .then((users) => {
        const eligible = users.filter((user) => user.role !== 'developer');
        setStaff(eligible.map((user) => ({ uid: user.uid, name: user.displayName, position: user.position ?? '' })));
        setAccounts(eligible.map((user) => ({ uid: user.uid, displayName: user.displayName, nameParts: user.nameParts })));
      })
      .catch(() => { /* Names can still be typed by hand; links are made later with "Link to staff accounts". */ });
    return () => stops.forEach((stop) => stop());
  }, [uid, isAdmin]);

  const people = useMemo(() => mergePeople(staff, items), [staff, items]);
  const accountIndex = useMemo(() => (accounts ? indexAccounts(accounts) : null), [accounts]);
  const settingsSaved = Boolean(saved?.exists);
  return { items, settings: settingsSaved ? saved!.settings : fallback, settingsSaved, people, accounts, accountIndex, loading, error };
}
