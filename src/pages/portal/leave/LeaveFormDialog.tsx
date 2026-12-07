import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { UserProfile } from '../../../features/auth/types';
import {
  COMMUTATION, LEAVE_GROUPS, LEAVE_STATUSES, LEAVE_TYPES, LEAVE_WHERE, OTHER_PURPOSES, SICK_WHERE, STUDY_TYPES,
  hasVacationLeave, leaveGroupLabel, signatoryLabel,
  type ChargeTo, type LeaveApplication, type LeaveApplicationDraft, type LeaveGroup, type LeaveType,
} from '../../../features/leave/types';
import { countWorkdays, defaultChargeTo, formatRange, signatoryChain, today } from '../../../lib/leaveCredits';
import { createLeaveApplication, updateLeaveApplication } from '../../../lib/leaveStore';
import { errorText } from '../documents/shared';
import { auditLeave } from './leaveAudit';
import { daysText, leaveGroupOf, namePartsOf, useModalDialog, type LeavePerson } from './shared';
import type { LeaveData } from './useLeaveData';

interface LeaveFormDialogProps {
  open: boolean;
  /** People the leave may be filed for. Staff only get themselves. */
  people: LeavePerson[];
  /** Pre-selected person for a new application. */
  staffUid?: string;
  /** The application to edit (admins only), or null to file a new one. */
  editing: LeaveApplication | null;
  isAdmin: boolean;
  actor: UserProfile;
  data: LeaveData;
  onSaved: (message: string) => void;
  onClose: () => void;
}

const VACATION_DETAILS: LeaveType[] = ['Vacation Leave', 'Special Privilege Leave'];

function blankDraft(person: LeavePerson | undefined, group: LeaveGroup): LeaveApplicationDraft {
  const type: LeaveType = hasVacationLeave(group) ? 'Vacation Leave' : 'Sick Leave';
  return {
    staffUid: person?.uid ?? '', staffName: person?.displayName ?? '', staffNameParts: namePartsOf(person), group, position: person?.position ?? '', salary: person?.salary ?? '',
    type, othersType: '', chargeTo: defaultChargeTo(type, group), dateFiled: today(), from: '', to: '', days: 0,
    inclusiveDates: '', where: '', place: '', sickWhere: '', illness: '', womenIllness: '', studyType: '', otherPurpose: '',
    commutation: 'Not Requested', remarks: '', status: 'Pending', payDays: '', noPayDays: '', otherDays: '',
    disapprovalReason: '', actionDate: '', actionBy: '',
  };
}

function draftOf(application: LeaveApplication): LeaveApplicationDraft {
  const { id: _id, createdBy: _by, createdAt: _at, updatedAt: _up, ...draft } = application;
  return draft;
}

/** Clears 6.B details that do not apply to the chosen type, so the printed form stays clean. */
function tidy(draft: LeaveApplicationDraft): LeaveApplicationDraft {
  const vacation = VACATION_DETAILS.includes(draft.type);
  return {
    ...draft,
    othersType: draft.type === 'Others' ? draft.othersType.trim() : '',
    where: vacation ? draft.where : '', place: vacation ? draft.place.trim() : '',
    sickWhere: draft.type === 'Sick Leave' ? draft.sickWhere : '', illness: draft.type === 'Sick Leave' ? draft.illness.trim() : '',
    womenIllness: draft.type === 'Special Leave Benefits for Women' ? draft.womenIllness.trim() : '',
    studyType: draft.type === 'Study Leave' ? draft.studyType : '',
    position: draft.position.trim(), salary: draft.salary.trim(), remarks: draft.remarks.trim(),
    inclusiveDates: draft.inclusiveDates.trim(), disapprovalReason: draft.status === 'Disapproved' ? draft.disapprovalReason.trim() : '',
  };
}

function validate(draft: LeaveApplicationDraft): string {
  if (!draft.staffUid) return 'Choose the staff member.';
  if (!draft.from || !draft.to) return 'Enter the From and To dates of the leave.';
  if (draft.to < draft.from) return 'The To date is before the From date.';
  if (!(draft.days > 0) || draft.days > 366) return 'Enter the number of working days (more than 0, at most 366).';
  if (draft.type === 'Others' && !draft.othersType.trim()) return 'Type the kind of leave on the "Others" line, e.g. CTO.';
  return '';
}

export function LeaveFormDialog({ open, people, staffUid, editing, isAdmin, actor, data, onSaved, onClose }: LeaveFormDialogProps) {
  const dialog = useModalDialog(open);
  const [draft, setDraft] = useState<LeaveApplicationDraft>(() => blankDraft(undefined, 'teacher'));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { profileOf, balancesOf, signatories } = data;

  /**
   * Admins get the saved form, or a guess from the position when none is saved.
   * Staff filing for themselves must use the saved form (Teacher when none), as firestore.rules require.
   */
  const groupFor = (person: LeavePerson | undefined): LeaveGroup => {
    if (!person) return 'teacher';
    const profile = profileOf(person.uid);
    return isAdmin ? leaveGroupOf(person, profile) : profile.group;
  };

  // Reset the form each time it opens.
  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) { setDraft(draftOf(editing)); return; }
    const person = people.find((item) => item.uid === staffUid) ?? people[0];
    setDraft(blankDraft(person, groupFor(person)));
    // Runs only when the dialog opens, so live data updates never wipe what the user typed.
  }, [open, editing]);

  const set = <K extends keyof LeaveApplicationDraft>(key: K, value: LeaveApplicationDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  /** Fills the person's name, position, salary and leave form from their account. */
  function changePerson(uid: string) {
    const person = people.find((item) => item.uid === uid);
    const group = groupFor(person);
    setDraft((current) => ({
      ...current, staffUid: uid, staffName: person?.displayName ?? '', staffNameParts: namePartsOf(person),
      position: person?.position ?? '', salary: person?.salary ?? '', group, chargeTo: defaultChargeTo(current.type, group),
    }));
  }

  function changeType(type: LeaveType) {
    setDraft((current) => ({ ...current, type, chargeTo: defaultChargeTo(type, current.group) }));
  }

  function changeGroup(group: LeaveGroup) {
    setDraft((current) => ({ ...current, group, chargeTo: defaultChargeTo(current.type, group) }));
  }

  function changeDates(key: 'from' | 'to', value: string) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === 'from' && value && (!next.to || next.to < value)) next.to = value;
      if (next.from && next.to && next.to >= next.from) next.days = countWorkdays(next.from, next.to);
      return next;
    });
  }

  async function submit() {
    const problem = validate(draft);
    if (problem) { setError(problem); return; }
    const clean = tidy(draft);
    // Staff file a request only; the action fields are the administrator's.
    const payload: LeaveApplicationDraft = isAdmin ? clean : {
      ...clean, staffUid: actor.uid, staffName: actor.displayName, staffNameParts: namePartsOf(actor), group: profileOf(actor.uid).group, status: 'Pending',
      payDays: '', noPayDays: '', otherDays: '', disapprovalReason: '', actionDate: '', actionBy: '',
    };
    setBusy(true); setError('');
    try {
      if (editing) {
        const updated = { ...editing, ...payload };
        await updateLeaveApplication(updated);
        auditLeave('LEAVE_UPDATE', updated, editing);
      } else {
        const id = await createLeaveApplication(payload, actor.uid);
        auditLeave('LEAVE_FILE', { ...payload, id, createdBy: actor.uid, createdAt: 0, updatedAt: 0 });
      }
      onSaved(editing ? 'Leave application updated.' : isAdmin ? `Leave filed for ${payload.staffName}.` : 'Your leave application was sent for approval.');
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not save the leave application.'));
    } finally {
      setBusy(false);
    }
  }

  const balance = draft.staffUid ? balancesOf(draft.staffUid) : null;
  const showVl = hasVacationLeave(draft.group);
  const available = draft.chargeTo === 'VL' ? balance?.vl : draft.chargeTo === 'SL' ? balance?.sl : undefined;
  const chain = signatoryChain(draft.group, draft.days);
  // Typed inclusive dates mean the days are not one range, so the weekday count of From–To is likely too high.
  const rangeCount = draft.from && draft.to && draft.to >= draft.from ? countWorkdays(draft.from, draft.to) : 0;
  const rangeDays = draft.inclusiveDates.trim() && rangeCount > 0 && draft.days === rangeCount ? rangeCount : null;
  const signer = (key: keyof typeof signatoryLabel) =>
    signatories[key].name ? `${signatories[key].name}, ${signatories[key].position || signatoryLabel[key]}` : `${signatoryLabel[key]} (name not set)`;

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby="leave-form-title" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id="leave-form-title">{editing ? 'Edit leave application' : 'Application for leave'}</h2>
            <p className="modal-context">CS Form No. 6, Revised 2020 · {leaveGroupLabel(draft.group)} form</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>

        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          <div className="form-grid">
            {isAdmin && !editing ? (
              <label className="field">
                <span>Staff member</span>
                <select value={draft.staffUid} onChange={(event) => changePerson(event.target.value)} required>
                  {!draft.staffUid && <option value="">Choose…</option>}
                  {people.map((person) => <option key={person.uid} value={person.uid}>{person.displayName}</option>)}
                </select>
              </label>
            ) : (
              <div className="field">
                <span>Staff member</span>
                <p className="field-static">{draft.staffName}</p>
              </div>
            )}
            {isAdmin ? (
              <label className="field">
                <span>
                  Leave form{' '}
                  <small>{!editing && draft.staffUid && !profileOf(draft.staffUid).updatedAt ? 'From the position; no leave settings saved' : 'Sets the signatories'}</small>
                </span>
                <select value={draft.group} onChange={(event) => changeGroup(event.target.value as LeaveGroup)}>
                  {LEAVE_GROUPS.map((group) => <option key={group} value={group}>{leaveGroupLabel(group)}</option>)}
                </select>
              </label>
            ) : (
              <label className="field">
                <span>Date of filing</span>
                <input type="date" value={draft.dateFiled} onChange={(event) => set('dateFiled', event.target.value)} required />
              </label>
            )}
            <label className="field">
              <span>Position</span>
              <input value={draft.position} onChange={(event) => set('position', event.target.value)} maxLength={120} />
            </label>
            <label className="field">
              <span>Salary <small>Optional</small></span>
              <input value={draft.salary} onChange={(event) => set('salary', event.target.value)} maxLength={40} inputMode="decimal" />
            </label>
            {isAdmin && (
              <label className="field">
                <span>Date of filing</span>
                <input type="date" value={draft.dateFiled} onChange={(event) => set('dateFiled', event.target.value)} required />
              </label>
            )}
          </div>

          <fieldset className="form-section">
            <legend>6.A Type of leave</legend>
            <div className="form-grid">
              <label className="field">
                <span>Type of leave</span>
                <select value={draft.type} onChange={(event) => changeType(event.target.value as LeaveType)}>
                  {LEAVE_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              {draft.type === 'Others' ? (
                <label className="field">
                  <span>Others (specify)</span>
                  <input value={draft.othersType} onChange={(event) => set('othersType', event.target.value)} maxLength={120} placeholder="e.g. CTO" required />
                </label>
              ) : isAdmin ? (
                <label className="field">
                  <span>Charge to</span>
                  <select value={draft.chargeTo} onChange={(event) => set('chargeTo', event.target.value as ChargeTo)}>
                    {showVl && <option value="VL">Vacation Leave credits</option>}
                    <option value="SL">Sick Leave credits</option>
                    <option value="None">Not charged</option>
                  </select>
                </label>
              ) : null}
            </div>
            {balance && (
              <p className="field-hint">
                Current balance: {showVl && <>Vacation Leave <strong>{daysText(balance.vl)}</strong> · </>}Sick Leave <strong>{daysText(balance.sl)}</strong> day(s).
                {available !== undefined && draft.days > available && (
                  <> <strong className="text-warning">Only {daysText(Math.max(available, 0))} day(s) are available; the rest would be without pay.</strong></>
                )}
              </p>
            )}
          </fieldset>

          <fieldset className="form-section">
            <legend>6.C Working days applied for</legend>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>From</span>
                <input type="date" value={draft.from} onChange={(event) => changeDates('from', event.target.value)} required />
              </label>
              <label className="field">
                <span>To</span>
                <input type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => changeDates('to', event.target.value)} required />
              </label>
              <label className="field">
                <span>Working days</span>
                <input type="number" min="0.5" max="366" step="0.5" value={draft.days || ''} onChange={(event) => set('days', Number(event.target.value))} required />
              </label>
            </div>
            <p className="field-hint">Weekdays are counted automatically. Change the number for holidays or half days.</p>
            <label className="field">
              <span>Inclusive dates as printed <small>Optional, for days that are not one range</small></span>
              <input value={draft.inclusiveDates} onChange={(event) => set('inclusiveDates', event.target.value)} maxLength={120} placeholder="e.g. 12/02-04, 07, 09-11/2026" aria-describedby={rangeDays !== null ? 'leave-days-check' : undefined} />
            </label>
            {rangeDays !== null && (
              <p className="field-hint" id="leave-days-check" role="status">
                <strong className="text-warning">
                  Check working days: {daysText(rangeDays)} counts every weekday from {formatRange(draft.from, draft.to)}.
                  These dates only change what is printed, so enter the days actually taken in Working days.
                </strong>
              </p>
            )}
          </fieldset>

          <fieldset className="form-section">
            <legend>6.B Details of leave</legend>
            {VACATION_DETAILS.includes(draft.type) && (
              <div className="form-grid">
                <label className="field">
                  <span>Location</span>
                  <select value={draft.where} onChange={(event) => set('where', event.target.value as typeof draft.where)}>
                    {LEAVE_WHERE.map((value) => <option key={value} value={value}>{value || 'Not stated'}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Place / country</span>
                  <input value={draft.place} onChange={(event) => set('place', event.target.value)} maxLength={120} />
                </label>
              </div>
            )}
            {draft.type === 'Sick Leave' && (
              <div className="form-grid">
                <label className="field">
                  <span>Where</span>
                  <select value={draft.sickWhere} onChange={(event) => set('sickWhere', event.target.value as typeof draft.sickWhere)}>
                    {SICK_WHERE.map((value) => <option key={value} value={value}>{value || 'Not stated'}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Illness</span>
                  <input value={draft.illness} onChange={(event) => set('illness', event.target.value)} maxLength={120} />
                </label>
              </div>
            )}
            {draft.type === 'Special Leave Benefits for Women' && (
              <label className="field">
                <span>Illness</span>
                <input value={draft.womenIllness} onChange={(event) => set('womenIllness', event.target.value)} maxLength={120} />
              </label>
            )}
            {draft.type === 'Study Leave' && (
              <label className="field">
                <span>Purpose of study leave</span>
                <select value={draft.studyType} onChange={(event) => set('studyType', event.target.value as typeof draft.studyType)}>
                  {STUDY_TYPES.map((value) => <option key={value} value={value}>{value || 'Not stated'}</option>)}
                </select>
              </label>
            )}
            <div className="form-grid">
              <label className="field">
                <span>Other purpose <small>Optional</small></span>
                <select value={draft.otherPurpose} onChange={(event) => set('otherPurpose', event.target.value as typeof draft.otherPurpose)}>
                  {OTHER_PURPOSES.map((value) => <option key={value} value={value}>{value || 'None'}</option>)}
                </select>
              </label>
              <label className="field">
                <span>6.D Commutation</span>
                <select value={draft.commutation} onChange={(event) => set('commutation', event.target.value as typeof draft.commutation)}>
                  {COMMUTATION.map((value) => <option key={value} value={value}>{value || 'Not stated'}</option>)}
                </select>
              </label>
            </div>
            <label className="field">
              <span>Remarks <small>Optional</small></span>
              <textarea className="textarea-short" value={draft.remarks} onChange={(event) => set('remarks', event.target.value)} maxLength={500} />
            </label>
          </fieldset>

          {/* Staff see this section locked; submit() also clears it for them and firestore.rules enforce it. */}
          <fieldset className="form-section" disabled={!isAdmin} aria-describedby="leave-action-notice">
            <legend>7. Action on application</legend>
            <p className="alert alert-info" id="leave-action-notice">
              <Icon name="lock" size={18} />
              <span>
                <strong>This section is for the Action Officer only.</strong>
                {!isAdmin && ' The school administrator fills it in after you send the application.'}
              </span>
            </p>
            <div className="form-grid">
              <label className="field">
                <span>Status</span>
                <select value={draft.status} onChange={(event) => set('status', event.target.value as typeof draft.status)}>
                  {LEAVE_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Date of action</span>
                <input type="date" value={draft.actionDate} onChange={(event) => set('actionDate', event.target.value)} />
              </label>
            </div>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>7.C Days with pay</span>
                <input value={draft.payDays} onChange={(event) => set('payDays', event.target.value)} maxLength={20} />
              </label>
              <label className="field">
                <span>Days without pay</span>
                <input value={draft.noPayDays} onChange={(event) => set('noPayDays', event.target.value)} maxLength={20} />
              </label>
              <label className="field">
                <span>Others (specify)</span>
                <input value={draft.otherDays} onChange={(event) => set('otherDays', event.target.value)} maxLength={60} />
              </label>
            </div>
            {draft.status === 'Disapproved' && (
              <label className="field">
                <span>Disapproved due to</span>
                <input value={draft.disapprovalReason} onChange={(event) => set('disapprovalReason', event.target.value)} maxLength={300} />
              </label>
            )}
          </fieldset>

          <div className="leave-chain" aria-label="Signatories on the printed form">
            <strong>Signs the printed form</strong>
            <dl>
              <div><dt>7.A Certifies credits</dt><dd>{signer(chain.certify)}</dd></div>
              <div><dt>7.B Recommends</dt><dd>{signer(chain.recommend)}</dd></div>
              <div><dt>7.C/D Approves</dt><dd>{signer(chain.approve)}</dd></div>
            </dl>
          </div>
        </div>

        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : isAdmin ? 'File leave' : 'Send for approval'}</button>
        </footer>
      </form>
    </dialog>
  );
}
