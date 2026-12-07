import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { PROPERTY_CONDITIONS, type PropertyCondition, type PropertyItem, type ReturnPurpose } from '../../../features/property/types';
import { today } from '../../../lib/leaveCredits';
import { returnPropertyItem, type PropertyActor } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { auditProperty } from './propertyAudit';

interface ReturnDialogProps {
  item: PropertyItem | null;
  actor: PropertyActor;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** In case of return: the item goes back to the custodian, for disposal or for transfer. */
export function ReturnDialog({ item, actor, onSaved, onClose }: ReturnDialogProps) {
  const open = Boolean(item);
  const dialog = useModalDialog(open);
  const [date, setDate] = useState(today());
  const [quantity, setQuantity] = useState(1);
  const [purpose, setPurpose] = useState<ReturnPurpose>('transfer');
  const [condition, setCondition] = useState<PropertyCondition>('Serviceable');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    setDate(today()); setQuantity(item.quantity); setReason(''); setError('');
    setPurpose(item.condition === 'Unserviceable' ? 'disposal' : 'transfer');
    setCondition(item.condition);
  }, [item?.id]);

  function choosePurpose(value: ReturnPurpose) {
    setPurpose(value);
    if (value === 'disposal' && condition === 'Serviceable') setCondition('Unserviceable');
  }

  async function submit() {
    if (!item) return;
    if (!date) { setError('Enter the date the item was returned.'); return; }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) { setError(`Quantity must be from 1 to ${item.quantity}.`); return; }
    setBusy(true); setError('');
    try {
      await returnPropertyItem(item, { date, quantity, purpose, reason: reason.trim().slice(0, 300), condition }, actor);
      auditProperty('PROPERTY_RETURN', item.id, { ...item, status: 'returned', condition, holder: { name: '' } }, item);
      onSaved(`${item.propertyNo} returned to the custodian for ${purpose}.`);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not record the return.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="property-return-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="property-return-title">Return to custodian</h2>
            {item && <p className="modal-context">{item.propertyNo} · from {item.holder.name || 'stock'}</p>}
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <fieldset className="field">
            <legend>Next step</legend>
            <label className="checkbox">
              <input type="radio" name="return-purpose" checked={purpose === 'transfer'} onChange={() => choosePurpose('transfer')} />
              For transfer: issue it to someone else and print a new sticker
            </label>
            <label className="checkbox">
              <input type="radio" name="return-purpose" checked={purpose === 'disposal'} onChange={() => choosePurpose('disposal')} />
              For disposal: record the disposal and print the Waste Materials Report (WMR)
            </label>
          </fieldset>
          <div className="form-grid">
            <label className="field">
              <span>Date returned</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
            </label>
            <label className="field">
              <span>Quantity returned</span>
              <input type="number" min="1" max={item?.quantity} step="1" value={quantity || ''} onChange={(event) => setQuantity(Number(event.target.value))} />
            </label>
          </div>
          <label className="field">
            <span>Condition on return</span>
            <select value={condition} onChange={(event) => setCondition(event.target.value as PropertyCondition)}>
              {PROPERTY_CONDITIONS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Reason <small>Printed in the register</small></span>
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} placeholder="e.g. Due to earthquake" />
          </label>
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Record return'}</button>
        </footer>
      </form>
    </dialog>
  );
}
