import { useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import {
  ACCRUAL_MODES, LEAVE_GROUPS, hasVacationLeave, leaveGroupLabel,
  type AccrualMode, type LeaveGroup, type LeaveProfile, type ServiceCredit,
} from '../../../features/leave/types';
import { recordAuditEvent } from '../../../lib/auditService';
import { parseDay } from '../../../lib/leaveCredits';
import { saveLeaveProfile } from '../../../lib/leaveStore';
import { randomUUID } from '../../../lib/randomId';
import { errorText } from '../documents/shared';
import { leaveGroupOf, useModalDialog, type LeavePerson } from './shared';

interface LeaveSettingsDialogProps {
  /** Mount with a `key` per person; the dialog opens when mounted. */
  person: LeavePerson;
  profile: LeaveProfile;
  actorUid: string;
  onSaved: (message: string) => void;
  onClose: () => void;
}

const ACCRUAL_LABEL: Record<AccrualMode, string> = {
  none: 'No automatic credits',
  monthly: '1.25 VL and 1.25 SL every month',
  yearly: 'Fixed days every January 1',
};

const MAX_SERVICE_CREDITS = 200;

function validate(profile: LeaveProfile): string {
  if (profile.creditAsOf && !parseDay(profile.creditAsOf)) return 'Enter a valid "balance as of" date.';
  if (profile.accrual !== 'none' && !profile.creditAsOf) return 'Automatic credits start from the "balance as of" date. Enter it first.';
  for (const value of [profile.vlBegin, profile.slBegin]) if (!Number.isFinite(value) || value < -1000 || value > 10000) return 'Starting balances must be between -1000 and 10000 days.';
  for (const value of [profile.vlYear, profile.slYear]) if (!Number.isFinite(value) || value < 0 || value > 1000) return 'Days per year must be between 0 and 1000.';
  for (const credit of profile.serviceCredits) {
    if (!parseDay(credit.date)) return 'Every service credit needs the date it was earned.';
    if (!(credit.days > 0) || credit.days > 1000) return 'Service credit days must be more than 0.';
  }
  return '';
}

/** An admin sets which form a person uses and where their leave credits start. */
export function LeaveSettingsDialog({ person, profile, actorUid, onSaved, onClose }: LeaveSettingsDialogProps) {
  const dialog = useModalDialog(true);
  // Before the first save, start from the form guessed from the position.
  const [draft, setDraft] = useState<LeaveProfile>(() => ({ ...profile, group: leaveGroupOf(person, profile) }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof LeaveProfile>(key: K, value: LeaveProfile[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const setCredit = (id: string, patch: Partial<ServiceCredit>) =>
    set('serviceCredits', draft.serviceCredits.map((credit) => (credit.id === id ? { ...credit, ...patch } : credit)));
  const showVl = hasVacationLeave(draft.group);

  async function submit() {
    const clean: LeaveProfile = {
      ...draft,
      // Teachers keep no Vacation Leave balance.
      vlBegin: showVl ? draft.vlBegin : 0, vlYear: showVl ? draft.vlYear : 0,
      serviceCredits: draft.serviceCredits.map((credit) => ({ ...credit, reason: credit.reason.trim().slice(0, 200), to: showVl ? credit.to : 'SL' })),
    };
    const problem = validate(clean);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      await saveLeaveProfile(clean, actorUid);
      const summary = (item: LeaveProfile) => ({
        staffName: person.displayName, group: item.group, creditAsOf: item.creditAsOf, accrual: item.accrual,
      });
      void recordAuditEvent('LEAVE_SETTINGS_UPDATE', {
        sheet: 'leaveProfiles', recordId: person.uid, oldValue: summary(profile), newValue: summary(clean),
      });
      onSaved(`Leave settings of ${person.displayName} saved.`);
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not save the leave settings.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby="leave-settings-title" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="leave-settings-title">Leave settings</h2>
            <p className="modal-context">{person.displayName}</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>

        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          <label className="field">
            <span>Leave form</span>
            <select value={draft.group} onChange={(event) => set('group', event.target.value as LeaveGroup)}>
              {LEAVE_GROUPS.map((group) => <option key={group} value={group}>{leaveGroupLabel(group)}</option>)}
            </select>
            <small className="field-hint">
              Picks the signatories on the printed form. Teachers' leave cards show Sick Leave only; Administrative Officers and School Heads show Vacation and Sick Leave.
            </small>
          </label>

          <fieldset className="form-section">
            <legend>Starting balance</legend>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>Balance as of</span>
                <input type="date" value={draft.creditAsOf} onChange={(event) => set('creditAsOf', event.target.value)} />
              </label>
              {showVl && (
                <label className="field">
                  <span>Vacation Leave (days)</span>
                  <input type="number" step="0.001" value={draft.vlBegin} onChange={(event) => set('vlBegin', Number(event.target.value))} />
                </label>
              )}
              <label className="field">
                <span>Sick Leave (days)</span>
                <input type="number" step="0.001" value={draft.slBegin} onChange={(event) => set('slBegin', Number(event.target.value))} />
              </label>
            </div>
            <p className="field-hint">Approved leaves before this date are not counted.</p>
          </fieldset>

          <fieldset className="form-section">
            <legend>Automatic credits</legend>
            <label className="field">
              <span>How credits are earned</span>
              <select value={draft.accrual} onChange={(event) => set('accrual', event.target.value as AccrualMode)}>
                {ACCRUAL_MODES.map((mode) => <option key={mode} value={mode}>{ACCRUAL_LABEL[mode]}</option>)}
              </select>
            </label>
            {draft.accrual === 'yearly' && (
              <div className="form-grid">
                {showVl && (
                  <label className="field">
                    <span>Vacation Leave days per year</span>
                    <input type="number" min="0" step="0.001" value={draft.vlYear} onChange={(event) => set('vlYear', Number(event.target.value))} />
                  </label>
                )}
                <label className="field">
                  <span>Sick Leave days per year</span>
                  <input type="number" min="0" step="0.001" value={draft.slYear} onChange={(event) => set('slYear', Number(event.target.value))} />
                </label>
              </div>
            )}
          </fieldset>

          <fieldset className="form-section">
            <legend>Service credits</legend>
            {draft.serviceCredits.length ? (
              <div className="service-credits">
                {draft.serviceCredits.map((credit, index) => (
                  <div className="service-credit-row" key={credit.id}>
                    <label className="field">
                      <span>Date earned</span>
                      <input type="date" value={credit.date} onChange={(event) => setCredit(credit.id, { date: event.target.value })} />
                    </label>
                    <label className="field">
                      <span>Days</span>
                      <input type="number" min="0" step="0.001" value={credit.days || ''} onChange={(event) => setCredit(credit.id, { days: Number(event.target.value) })} />
                    </label>
                    {showVl && (
                      <label className="field">
                        <span>Add to</span>
                        <select value={credit.to} onChange={(event) => setCredit(credit.id, { to: event.target.value as 'VL' | 'SL' })}>
                          <option value="VL">Vacation Leave</option>
                          <option value="SL">Sick Leave</option>
                        </select>
                      </label>
                    )}
                    <label className="field grow">
                      <span>Reason / memo no.</span>
                      <input value={credit.reason} onChange={(event) => setCredit(credit.id, { reason: event.target.value })} maxLength={200} />
                    </label>
                    <button
                      className="icon-button icon-button-danger"
                      type="button"
                      onClick={() => set('serviceCredits', draft.serviceCredits.filter((item) => item.id !== credit.id))}
                    >
                      <Icon name="trash" size={17} label={`Remove service credit ${index + 1}`} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="panel-empty">No service credits yet.</p>
            )}
            <div>
              <button
                className="button button-small button-outline"
                type="button"
                disabled={draft.serviceCredits.length >= MAX_SERVICE_CREDITS}
                onClick={() => set('serviceCredits', [...draft.serviceCredits, { id: randomUUID(), date: '', days: 0, to: showVl ? 'VL' : 'SL', reason: '' }])}
              >
                <Icon name="plus" size={16} /> Add service credit
              </button>
            </div>
          </fieldset>
        </div>

        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
        </footer>
      </form>
    </dialog>
  );
}
