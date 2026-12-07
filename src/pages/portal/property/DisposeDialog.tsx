import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { DISPOSAL_METHODS, isSale, type DisposalMethod, type PropertyItem } from '../../../features/property/types';
import { today } from '../../../lib/leaveCredits';
import { disposePropertyItem, type PropertyActor } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { auditProperty } from './propertyAudit';

interface DisposeDialogProps {
  item: PropertyItem | null;
  actor: PropertyActor;
  onSaved: (message: string, itemId: string) => void;
  onClose: () => void;
}

const amountOf = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.min(parsed, 1000000000) : NaN;
};

/** Edits a returned item for disposal. The details print on the Waste Materials Report (WMR). */
export function DisposeDialog({ item, actor, onSaved, onClose }: DisposeDialogProps) {
  const open = Boolean(item);
  const dialog = useModalDialog(open);
  const [date, setDate] = useState(today());
  const [quantity, setQuantity] = useState(1);
  const [method, setMethod] = useState<DisposalMethod>('Destroyed');
  const [transferredTo, setTransferredTo] = useState('');
  const [appraised, setAppraised] = useState('');
  const [orNo, setOrNo] = useState('');
  const [orDate, setOrDate] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    setDate(today()); setQuantity(item.returned.quantity || item.quantity); setMethod('Destroyed'); setTransferredTo('');
    setAppraised(''); setOrNo(''); setOrDate(''); setAmount(''); setError('');
  }, [item?.id]);

  const sale = isSale(method);
  const transfer = method === 'Transferred without cost';

  async function submit() {
    if (!item) return;
    const appraisedValue = appraised ? amountOf(appraised) : 0;
    const saleAmount = sale && amount ? amountOf(amount) : 0;
    if (!date) { setError('Enter the date of disposal.'); return; }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) { setError(`Quantity must be from 1 to ${item.quantity}.`); return; }
    if (transfer && !transferredTo.trim()) { setError('Enter the agency or entity the item was transferred to.'); return; }
    if (Number.isNaN(appraisedValue) || Number.isNaN(saleAmount)) { setError('Enter amounts as numbers, or leave them blank.'); return; }
    setBusy(true); setError('');
    try {
      await disposePropertyItem(item, {
        quantity,
        disposal: {
          date, method, transferredTo: transfer ? transferredTo.trim().slice(0, 160) : '', appraisedValue,
          orNo: sale ? orNo.trim().slice(0, 40) : '', orDate: sale ? orDate : '', amount: saleAmount,
        },
      }, actor);
      auditProperty('PROPERTY_DISPOSE', item.id, { ...item, status: 'disposed', condition: 'Unserviceable', holder: { name: '' } }, item);
      onSaved(`${item.propertyNo} disposed. Print the Waste Materials Report (WMR) from its details.`, item.id);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not record the disposal.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="property-dispose-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="property-dispose-title">Edit for disposal</h2>
            {item && <p className="modal-context">{item.propertyNo} · {item.article}</p>}
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <p className="field-hint">The item is marked Unserviceable and Disposed, and leaves the active register.</p>
          <div className="form-grid">
            <label className="field">
              <span>Date of disposal</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
            </label>
            <label className="field">
              <span>Quantity disposed</span>
              <input type="number" min="1" max={item?.quantity} step="1" value={quantity || ''} onChange={(event) => setQuantity(Number(event.target.value))} />
            </label>
            <label className="field">
              <span>Disposed of by</span>
              <select value={method} onChange={(event) => setMethod(event.target.value as DisposalMethod)}>
                {DISPOSAL_METHODS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Appraised value <small>Optional</small></span>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={appraised} onChange={(event) => setAppraised(event.target.value)} />
            </label>
          </div>
          {transfer && (
            <label className="field">
              <span>Transferred without cost to <small>Name of the agency or entity</small></span>
              <input value={transferredTo} onChange={(event) => setTransferredTo(event.target.value)} maxLength={160} required />
            </label>
          )}
          {sale && (
            <fieldset className="form-section">
              <legend>Record of sales</legend>
              <div className="form-grid form-grid-3">
                <label className="field">
                  <span>OR No.</span>
                  <input value={orNo} onChange={(event) => setOrNo(event.target.value)} maxLength={40} />
                </label>
                <label className="field">
                  <span>OR date</span>
                  <input type="date" value={orDate} onChange={(event) => setOrDate(event.target.value)} />
                </label>
                <label className="field">
                  <span>Amount</span>
                  <input type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} />
                </label>
              </div>
            </fieldset>
          )}
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button button-danger" disabled={busy}>{busy ? 'Saving…' : 'Record disposal'}</button>
        </footer>
      </form>
    </dialog>
  );
}
