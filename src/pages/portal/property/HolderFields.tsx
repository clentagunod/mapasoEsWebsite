import { useId } from 'react';
import type { Holder } from '../../../features/property/types';
import type { AccountIndex } from '../../../lib/propertyHolders';
import { findPerson, type PropertyPerson } from './usePropertyData';

interface HolderFieldsProps {
  value: Holder;
  people: PropertyPerson[];
  /** Staff accounts, so a name written another way (e.g. "DELA CRUZ, JUAN D.") still finds its position. */
  accountIndex?: AccountIndex | null;
  onChange: (value: Holder) => void;
  nameLabel?: string;
  required?: boolean;
}

/**
 * Accountable person: pick a staff account or type an office, e.g. "PRINCIPAL'S OFFICE".
 * A name that matches a staff account (in any order or punctuation) or an earlier holder in the register fills in
 * their position, replacing what was there (such as the previous holder's). It stays editable.
 */
export function HolderFields({ value, people, accountIndex, onChange, nameLabel = 'Office/Officer', required }: HolderFieldsProps) {
  const listId = useId();
  function setName(name: string) {
    const known = findPerson(people, name, accountIndex)?.position;
    onChange({ name, position: known || value.position });
  }
  return (
    <div className="form-grid">
      <label className="field">
        <span>{nameLabel} {!required && <small>Blank keeps it in stock</small>}</span>
        <input value={value.name} onChange={(event) => setName(event.target.value)} list={listId} maxLength={120} autoComplete="off" required={required} />
        <datalist id={listId}>
          {people.map((person) => <option key={person.uid} value={person.name}>{person.position}</option>)}
        </datalist>
      </label>
      <label className="field">
        <span>Position</span>
        <input value={value.position} onChange={(event) => onChange({ ...value, position: event.target.value })} maxLength={120} placeholder="e.g. TEACHER I" />
      </label>
    </div>
  );
}
