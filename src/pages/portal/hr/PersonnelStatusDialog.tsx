import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { EMPLOYMENT_STATUSES, isWorking, type EmploymentStatus, type PersonnelRecord } from '../../../features/personnel/types';
import { recordAuditEvent } from '../../../lib/auditService';
import { savePersonnel } from '../../../lib/personnelStore';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';

interface PersonnelStatusDialogProps {
  /** The record being edited, or null to close. */
  record: PersonnelRecord | null;
  name: string;
  actorUid: string;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Sets a staff member's employment status. The account itself is not changed. */
export function PersonnelStatusDialog({ record, name, actorUid, onSaved, onClose }: PersonnelStatusDialogProps) {
  const open = Boolean(record);
  const dialog = useModalDialog(open);
  const [status, setStatus] = useState<EmploymentStatus>('Active');
  const [effectiveDate, setEffectiveDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!record) return;
    setStatus(record.status); setEffectiveDate(record.effectiveDate); setNote(record.note); setError('');
  }, [record?.uid]);

  async function submit() {
    if (!record) return;
    setBusy(true); setError('');
    try {
      await savePersonnel({ ...record, status, effectiveDate, note }, actorUid);
      void recordAuditEvent('PERSONNEL_STATUS_UPDATE', {
        sheet: 'personnel', recordId: record.uid,
        oldValue: { status: record.status, effectiveDate: record.effectiveDate },
        newValue: { status, effectiveDate },
      });
      onSaved(`${name} is now ${status}.`);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not save the status.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="personnel-status-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="personnel-status-title">Employment status</h2>
            <p className="modal-context">{name}</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <div className="form-grid">
            <label className="field">
              <span>Status</span>
              <select value={status} onChange={(event) => setStatus(event.target.value as EmploymentStatus)}>
                {EMPLOYMENT_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Effective date <small>Optional</small></span>
              <input type="date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Note <small>Optional, e.g. the order or memo number</small></span>
            <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} />
          </label>
          <p className="field-hint">
            {isWorking(status)
              ? 'Counts as working: included in leave and required-report progress on the dashboard.'
              : 'Not working at the school: left out of leave and required-report progress. The account can still sign in; remove it in Settings if needed.'}
          </p>
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save status'}</button>
        </footer>
      </form>
    </dialog>
  );
}
