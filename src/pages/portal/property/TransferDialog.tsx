import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import {
  PROPERTY_CONDITIONS, TRANSFER_TYPES, emptyHolder,
  type Holder, type PropertyCondition, type PropertyItem, type TransferType,
} from '../../../features/property/types';
import { today } from '../../../lib/leaveCredits';
import { resolveHolderUid, type AccountIndex } from '../../../lib/propertyHolders';
import { transferPropertyItem, type PropertyActor } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { HolderFields } from './HolderFields';
import { auditProperty } from './propertyAudit';
import type { PropertyPerson } from './usePropertyData';

interface TransferDialogProps {
  item: PropertyItem | null;
  people: PropertyPerson[];
  /** Staff accounts for linking the new holder, or null when not loaded. */
  accountIndex: AccountIndex | null;
  actor: PropertyActor;
  /** Called with the saved item's id, so the page can offer the new sticker. */
  onSaved: (message: string, itemId: string) => void;
  onClose: () => void;
}

const TYPE_LABEL: Record<TransferType, string> = {
  Donation: 'Donation', Reassignment: 'Reassignment', Relocate: 'Relocate', Others: 'Others (specify)',
};

const cleanHolder = (value: Holder): Holder => ({
  name: value.name.replace(/\s+/g, ' ').trim().slice(0, 120), position: value.position.trim().slice(0, 120),
});

/**
 * Issues a stocked item, or transfers a returned one, to a new accountable person. The property
 * number stays the same. A transfer also records the Property Transfer Report (PTR) details.
 */
export function TransferDialog({ item, people, accountIndex, actor, onSaved, onClose }: TransferDialogProps) {
  const open = Boolean(item);
  const dialog = useModalDialog(open);
  const [holder, setHolder] = useState<Holder>(emptyHolder);
  const [date, setDate] = useState(today());
  const [condition, setCondition] = useState<PropertyCondition>('Serviceable');
  const [note, setNote] = useState('');
  const [from, setFrom] = useState<Holder>(emptyHolder);
  const [type, setType] = useState<TransferType>('Reassignment');
  const [typeOther, setTypeOther] = useState('');
  const [ptrNo, setPtrNo] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Only items back with the custodian are transferred; issuing from stock needs no PTR.
  const transfer = item?.status === 'returned';

  useEffect(() => {
    if (!item) return;
    const previous = item.returned.holder || item.holder.name;
    const person = people.find((entry) => entry.name.toLowerCase() === previous.toLowerCase());
    setHolder(emptyHolder()); setDate(today()); setCondition(item.condition); setNote(''); setError('');
    setFrom({ name: previous, position: person?.position ?? '' });
    setType('Reassignment'); setTypeOther(''); setPtrNo(''); setReason(item.returned.reason);
    // Only when another item opens, so live updates don't reset what is typed.
  }, [item?.id]);

  async function submit() {
    if (!item) return;
    const to = cleanHolder(holder);
    const released = cleanHolder(from);
    if (!to.name) { setError('Enter who receives the item.'); return; }
    if (!date) { setError('Enter the date of transfer.'); return; }
    if (transfer && !released.name) { setError('Enter who the item is transferred from.'); return; }
    if (transfer && type === 'Others' && !typeOther.trim()) { setError('Specify the transfer type, e.g. Retirement.'); return; }
    setBusy(true); setError('');
    try {
      await transferPropertyItem(item, {
        date, holder: to, condition, note: note.trim().slice(0, 200),
        // Re-issuing to the same holder keeps their link; anyone else is matched to an account.
        holderUid: resolveHolderUid(accountIndex, to.name, { name: item.holder.name, uid: item.holderUid }),
        report: transfer ? {
          ptrNo: ptrNo.trim().slice(0, 60), type, typeOther: type === 'Others' ? typeOther.trim().slice(0, 120) : '',
          reason: reason.trim().slice(0, 500), from: released,
        } : undefined,
      }, actor);
      auditProperty('PROPERTY_TRANSFER', item.id, { ...item, status: 'issued', condition, holder: to }, item);
      onSaved(
        transfer
          ? `${item.propertyNo} transferred to ${to.name}. Print the PTR, a new sticker and the ICS from Edit.`
          : `${item.propertyNo} issued to ${to.name}. Print the sticker and ICS from Edit.`,
        item.id,
      );
      onClose();
    } catch (err) {
      setError(errorText(err, transfer ? 'Could not record the transfer.' : 'Could not issue the item.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="property-transfer-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="property-transfer-title">{transfer ? 'Transfer item' : 'Issue item'}</h2>
            {item && <p className="modal-context">{item.propertyNo}{item.returned.holder && transfer ? ` · returned by ${item.returned.holder}` : ''}</p>}
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          {transfer && (
            <fieldset className="form-section">
              <legend>From (released/issued by)</legend>
              <HolderFields value={from} people={people} accountIndex={accountIndex} onChange={setFrom} nameLabel="Accountable officer/agency" required />
            </fieldset>
          )}
          <fieldset className="form-section">
            <legend>{transfer ? 'To (received by)' : 'Issued to'}</legend>
            <HolderFields value={holder} people={people} accountIndex={accountIndex} onChange={setHolder} nameLabel="New accountable person" required />
          </fieldset>
          <div className="form-grid">
            <label className="field">
              <span>Date</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
            </label>
            <label className="field">
              <span>Condition</span>
              <select value={condition} onChange={(event) => setCondition(event.target.value as PropertyCondition)}>
                {PROPERTY_CONDITIONS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </div>

          {transfer && (
            <fieldset className="form-section">
              <legend>Property Transfer Report (PTR)</legend>
              <fieldset className="field">
                <legend>Transfer type</legend>
                {TRANSFER_TYPES.map((value) => (
                  <label className="checkbox" key={value}>
                    <input type="radio" name="transfer-type" checked={type === value} onChange={() => setType(value)} />
                    {TYPE_LABEL[value]}
                  </label>
                ))}
              </fieldset>
              {type === 'Others' && (
                <label className="field">
                  <span>Specify</span>
                  <input value={typeOther} onChange={(event) => setTypeOther(event.target.value)} maxLength={120} placeholder="e.g. Retirement" required />
                </label>
              )}
              <label className="field">
                <span>PTR No. <small>Optional. Left blank prints a line</small></span>
                <input value={ptrNo} onChange={(event) => setPtrNo(event.target.value)} maxLength={60} />
              </label>
              <label className="field">
                <span>Reason for transfer</span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} />
              </label>
            </fieldset>
          )}

          <label className="field">
            <span>Note <small>Optional, shown in the history</small></span>
            <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
          </label>
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : transfer ? 'Transfer' : 'Issue'}</button>
        </footer>
      </form>
    </dialog>
  );
}
