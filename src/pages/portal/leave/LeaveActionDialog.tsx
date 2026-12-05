import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { UserProfile } from '../../../features/auth/types';
import type { LeaveApplication } from '../../../features/leave/types';
import { certifyCredits, round2, today } from '../../../lib/leaveCredits';
import { updateLeaveApplication } from '../../../lib/leaveStore';
import { errorText } from '../documents/shared';
import { auditLeave } from './leaveAudit';
import { daysText, leaveTypeText, useModalDialog } from './shared';
import type { LeaveData } from './useLeaveData';

interface LeaveActionDialogProps {
  application: LeaveApplication | null;
  decision: 'Approved' | 'Disapproved';
  actor: UserProfile;
  data: LeaveData;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Records the decision and the 7.C / 7.D details on one application. */
export function LeaveActionDialog({ application, decision, actor, data, onSaved, onClose }: LeaveActionDialogProps) {
  const open = Boolean(application);
  const dialog = useModalDialog(open);
  const [payDays, setPayDays] = useState('');
  const [noPayDays, setNoPayDays] = useState('');
  const [otherDays, setOtherDays] = useState('');
  const [reason, setReason] = useState('');
  const [actionDate, setActionDate] = useState(today());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Suggest days with and without pay from the credits available on the first day of leave.
  useEffect(() => {
    if (!application) return;
    setError(''); setReason(application.disapprovalReason); setOtherDays(application.otherDays); setActionDate(today());
    const credits = certifyCredits(application, data.profileOf(application.staffUid), data.applications, data.entries);
    const available = application.chargeTo === 'VL' ? credits.vl.total : application.chargeTo === 'SL' ? credits.sl.total : Infinity;
    const withPay = round2(Math.min(application.days, Math.max(available, 0)));
    setPayDays(application.payDays || daysText(withPay));
    setNoPayDays(application.noPayDays || (application.days > withPay ? daysText(round2(application.days - withPay)) : ''));
    // Only when a new application is opened.
  }, [application]);

  async function submit() {
    if (!application) return;
    if (decision === 'Disapproved' && !reason.trim()) { setError('Give the reason for disapproval. It prints in 7.D.'); return; }
    setBusy(true); setError('');
    try {
      const decided: LeaveApplication = {
        ...application, status: decision, actionDate, actionBy: actor.displayName,
        payDays: decision === 'Approved' ? payDays.trim() : '', noPayDays: decision === 'Approved' ? noPayDays.trim() : '',
        otherDays: decision === 'Approved' ? otherDays.trim() : '',
        disapprovalReason: decision === 'Disapproved' ? reason.trim() : '',
      };
      await updateLeaveApplication(decided);
      auditLeave(decision === 'Approved' ? 'LEAVE_APPROVE' : 'LEAVE_DISAPPROVE', decided, application);
      onSaved(`${leaveTypeText(application)} of ${application.staffName} ${decision.toLowerCase()}.`);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not save the decision.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal" aria-labelledby="leave-action-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="leave-action-title">{decision === 'Approved' ? 'Approve leave' : 'Disapprove leave'}</h2>
            {application && (
              <p className="modal-context">
                {application.staffName} · {leaveTypeText(application)} · {daysText(application.days)} day(s)
              </p>
            )}
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          {decision === 'Approved' ? (
            <div className="form-grid">
              <label className="field">
                <span>7.C Days with pay</span>
                <input value={payDays} onChange={(event) => setPayDays(event.target.value)} maxLength={20} />
              </label>
              <label className="field">
                <span>Days without pay</span>
                <input value={noPayDays} onChange={(event) => setNoPayDays(event.target.value)} maxLength={20} />
              </label>
              <label className="field">
                <span>Others (specify) <small>Optional</small></span>
                <input value={otherDays} onChange={(event) => setOtherDays(event.target.value)} maxLength={60} />
              </label>
              <label className="field">
                <span>Date of action</span>
                <input type="date" value={actionDate} onChange={(event) => setActionDate(event.target.value)} required />
              </label>
            </div>
          ) : (
            <>
              <label className="field">
                <span>7.D Disapproved due to</span>
                <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} required />
              </label>
              <label className="field">
                <span>Date of action</span>
                <input type="date" value={actionDate} onChange={(event) => setActionDate(event.target.value)} required />
              </label>
            </>
          )}
          {decision === 'Approved' && (
            <p className="field-hint">Days with pay are suggested from the credits available on the first day of leave.</p>
          )}
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className={decision === 'Approved' ? 'button' : 'button button-danger'} disabled={busy}>
            {busy ? 'Saving…' : decision === 'Approved' ? 'Approve' : 'Disapprove'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
