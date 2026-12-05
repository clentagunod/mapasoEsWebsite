import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { LeaveCardEntry, LeaveCardEntryDraft } from '../../../features/leave/types';
import { parseDay, today } from '../../../lib/leaveCredits';
import { createLeaveCardEntry, updateLeaveCardEntry } from '../../../lib/leaveStore';
import { errorText } from '../documents/shared';
import { auditCardEntry } from './leaveAudit';

interface LeaveCardEntryPanelProps {
  staffUid: string;
  staffName: string;
  showVacation: boolean;
  /** Entry being edited, or null to add a new one. */
  editing: LeaveCardEntry | null;
  actorUid: string;
  onCancelEdit: () => void;
  onSaved: (message: string) => void;
}

type NumberKey = 'vlEarned' | 'vlUsed' | 'vlWithoutPay' | 'slEarned' | 'slUsed' | 'slWithoutPay';
const NUMBER_FIELDS: { key: NumberKey; label: string }[] = [
  { key: 'vlEarned', label: 'Earned' }, { key: 'vlUsed', label: 'Used with pay' }, { key: 'vlWithoutPay', label: 'Without pay' },
  { key: 'slEarned', label: 'Earned' }, { key: 'slUsed', label: 'Used with pay' }, { key: 'slWithoutPay', label: 'Without pay' },
];

const blank = (staffUid: string): LeaveCardEntryDraft => ({
  staffUid, date: today(), particulars: '', vlEarned: 0, vlUsed: 0, vlWithoutPay: 0, slEarned: 0, slUsed: 0, slWithoutPay: 0, remarks: '',
});

/** Adds or edits a row on the leave card by hand. Earned adds to the balance; used with pay deducts. */
export function LeaveCardEntryPanel({ staffUid, staffName, showVacation, editing, actorUid, onCancelEdit, onSaved }: LeaveCardEntryPanelProps) {
  const [draft, setDraft] = useState<LeaveCardEntryDraft>(() => blank(staffUid));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setError('');
    if (editing) {
      const { id: _id, createdBy: _by, createdAt: _at, ...fields } = editing;
      setDraft(fields);
    } else {
      setDraft(blank(staffUid));
    }
  }, [editing, staffUid]);

  const set = <K extends keyof LeaveCardEntryDraft>(key: K, value: LeaveCardEntryDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  async function submit() {
    const clean: LeaveCardEntryDraft = {
      ...draft, particulars: draft.particulars.trim(), remarks: draft.remarks.trim(),
      ...(showVacation ? {} : { vlEarned: 0, vlUsed: 0, vlWithoutPay: 0 }),
    };
    if (!parseDay(clean.date)) { setError('Enter the date of the row.'); return; }
    if (!clean.particulars) { setError('Enter the particulars, e.g. "Adjustment" or "Leave without pay".'); return; }
    if (NUMBER_FIELDS.some(({ key }) => !Number.isFinite(clean[key]) || clean[key] < 0 || clean[key] > 1000)) {
      setError('Days must be between 0 and 1000.'); return;
    }
    if (NUMBER_FIELDS.every(({ key }) => !clean[key]) && !clean.remarks) { setError('Enter at least one number of days or a remark.'); return; }
    setBusy(true); setError('');
    try {
      if (editing) {
        await updateLeaveCardEntry({ ...editing, ...clean, staffUid: editing.staffUid });
        auditCardEntry('LEAVE_CARD_UPDATE', editing.id, clean, staffName, editing);
      } else {
        const id = await createLeaveCardEntry(clean, actorUid);
        auditCardEntry('LEAVE_CARD_ADD', id, clean, staffName);
      }
      onSaved(editing ? 'Leave card row updated.' : `Row added to the leave card of ${staffName}.`);
      if (editing) onCancelEdit(); else setDraft(blank(staffUid));
    } catch (err) {
      setError(errorText(err, 'Could not save the row.'));
    } finally {
      setBusy(false);
    }
  }

  const numberField = ({ key, label }: { key: NumberKey; label: string }) => (
    <label className="field" key={key}>
      <span>{label}</span>
      <input type="number" min="0" max="1000" step="0.001" value={draft[key] || ''} onChange={(event) => set(key, Number(event.target.value))} />
    </label>
  );

  return (
    <section className="panel" aria-labelledby="card-entry-title">
      <header className="panel-header">
        <div>
          <h3 id="card-entry-title">{editing ? 'Edit leave card row' : 'Add leave card row'}</h3>
          <p className="muted">For entries the card cannot work out by itself, such as adjustments, leave without pay or credits from another office.</p>
        </div>
      </header>
      <form className="card-entry-form" onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
        <div className="form-grid">
          <label className="field">
            <span>Date</span>
            <input type="date" value={draft.date} onChange={(event) => set('date', event.target.value)} required />
          </label>
          <label className="field">
            <span>Particulars</span>
            <input value={draft.particulars} onChange={(event) => set('particulars', event.target.value)} maxLength={200} required />
          </label>
        </div>
        {showVacation && (
          <fieldset className="form-section">
            <legend>Vacation Leave (days)</legend>
            <div className="form-grid form-grid-3">{NUMBER_FIELDS.slice(0, 3).map(numberField)}</div>
          </fieldset>
        )}
        <fieldset className="form-section">
          <legend>Sick Leave (days)</legend>
          <div className="form-grid form-grid-3">{NUMBER_FIELDS.slice(3).map(numberField)}</div>
        </fieldset>
        <label className="field">
          <span>Remarks <small>Optional</small></span>
          <input value={draft.remarks} onChange={(event) => set('remarks', event.target.value)} maxLength={300} />
        </label>
        <div className="form-actions">
          <button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save row' : 'Add row'}</button>
          {editing && <button className="button button-outline" type="button" onClick={onCancelEdit}>Cancel edit</button>}
        </div>
      </form>
    </section>
  );
}
