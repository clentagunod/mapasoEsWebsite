import { useEffect, useMemo, useState } from 'react';
import { config } from '../../../config/config';
import type { PropertyItem, PropertySettings } from '../../../features/property/types';
import { listManagedUsers } from '../../../lib/adminService';
import { watchSignatories } from '../../../lib/leaveStore';
import { emptyPropertySettings, watchPropertyItems, watchPropertySettings } from '../../../lib/propertyStore';
import { schoolName } from '../../../lib/school';
import { errorText } from '../documents/shared';

/** An accountable person offered in the name suggestions: a staff account or a name already in the register. */
export interface PropertyPerson { uid: string; name: string; position: string }

/** Names compared ignoring case and extra spaces. */
const personKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The known person with this name, if any. */
export const findPerson = (people: PropertyPerson[], name: string) => {
  const key = personKey(name);
  return key ? people.find((person) => personKey(person.name) === key) : undefined;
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
  loading: boolean;
  error: string;
}

/** Live register, print settings and the staff list, for administrators. */
export function usePropertyData(): PropertyData {
  const [items, setItems] = useState<PropertyItem[]>([]);
  const [saved, setSaved] = useState<{ settings: PropertySettings; exists: boolean } | null>(null);
  const [fallback, setFallback] = useState<PropertySettings>(() => ({
    ...emptyPropertySettings(),
    entityName: schoolName.toUpperCase(),
    schoolHead: { name: config.schoolHead.name.toUpperCase(), position: 'SCHOOL HEAD' },
  }));
  const [staff, setStaff] = useState<PropertyPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fail = (err: Error) => { setError(errorText(err, 'Could not load the property register.')); setLoading(false); };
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
      .then((users) => setStaff(users
        .filter((user) => user.role !== 'developer')
        .map((user) => ({ uid: user.uid, name: user.displayName, position: user.position ?? '' }))))
      .catch(() => { /* Names can still be typed by hand. */ });
    return () => stops.forEach((stop) => stop());
  }, []);

  const people = useMemo(() => mergePeople(staff, items), [staff, items]);
  const settingsSaved = Boolean(saved?.exists);
  return { items, settings: settingsSaved ? saved!.settings : fallback, settingsSaved, people, loading, error };
}
