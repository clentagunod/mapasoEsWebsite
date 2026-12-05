import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { SIGNATORY_KEYS, signatoryLabel, type LeaveSignatories, type SignatoryKey } from '../../../features/leave/types';
import { recordAuditEvent } from '../../../lib/auditService';
import { LONG_LEAVE_DAYS, signatoryChain } from '../../../lib/leaveCredits';
import { saveSignatories } from '../../../lib/leaveStore';
import { errorText } from '../documents/shared';

interface SignatoriesPanelProps {
  signatories: LeaveSignatories;
  actorUid: string;
  onSaved: (message: string) => void;
}

/** Each form version from the FORM 6 sheets, with the signers worked out by signatoryChain(). */
const CHAINS = ([
  ['Teacher', 'teacher', 1], ['Teacher, over 30 days', 'teacher', LONG_LEAVE_DAYS + 1],
  ['Administrative Officer', 'ao', 1],
  ['School Head', 'school_head', 1], ['School Head, over 30 days', 'school_head', LONG_LEAVE_DAYS + 1],
] as const).map(([form, group, days]) => ({ form, ...signatoryChain(group, days) }));

export function SignatoriesPanel({ signatories, actorUid, onSaved }: SignatoriesPanelProps) {
  const [draft, setDraft] = useState(signatories);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Show saved changes from other admins unless this admin has started typing.
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (!dirty) setDraft(signatories); }, [signatories, dirty]);

  const setSigner = (key: SignatoryKey, field: 'name' | 'position', value: string) => {
    setDirty(true);
    setDraft((current) => ({ ...current, [key]: { ...current[key], [field]: value } }));
  };

  async function submit() {
    const clean: LeaveSignatories = { ...draft, headerPlace: draft.headerPlace.trim() };
    for (const key of SIGNATORY_KEYS) clean[key] = { name: draft[key].name.trim(), position: draft[key].position.trim() };
    setBusy(true); setError('');
    try {
      await saveSignatories(clean, actorUid);
      // Log which roles changed, not the names themselves.
      const changed: string[] = SIGNATORY_KEYS.filter((key) =>
        clean[key].name !== signatories[key].name || clean[key].position !== signatories[key].position);
      if (clean.headerPlace !== signatories.headerPlace) changed.push('headerPlace');
      void recordAuditEvent('LEAVE_SIGNATORIES_UPDATE', { sheet: 'leaveSettings', recordId: 'signatories', newValue: { changed } });
      setDirty(false);
      onSaved('Signatories saved. New printouts use these names.');
    } catch (err) {
      setError(errorText(err, 'Could not save the signatories.'));
    } finally {
      setBusy(false);
    }
  }

  const nameOf = (key: SignatoryKey) => draft[key].name || <span className="muted">{signatoryLabel[key]}</span>;

  return (
    <div className="leave-signatories">
      <section className="panel" aria-labelledby="signatories-title">
        <header className="panel-header">
          <div>
            <h3 id="signatories-title">Signatories on the leave form</h3>
            <p className="muted">Names and positions printed in 7.A, 7.B and 7.C. Use the official spelling, e.g. "NORBERTO S. MANLANGIT, CE, MPA".</p>
          </div>
        </header>
        <form className="signatory-form" onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <label className="field">
            <span>Header place line <small>Printed under "Department of Education"</small></span>
            <input
              value={draft.headerPlace}
              onChange={(event) => { setDirty(true); setDraft((current) => ({ ...current, headerPlace: event.target.value })); }}
              maxLength={160}
              placeholder="e.g. Nabunturan, Davao de Oro"
            />
          </label>
          {SIGNATORY_KEYS.map((key) => (
            <fieldset className="form-section" key={key}>
              <legend>{signatoryLabel[key]}</legend>
              <div className="form-grid">
                <label className="field">
                  <span>Name</span>
                  <input value={draft[key].name} onChange={(event) => setSigner(key, 'name', event.target.value)} maxLength={120} autoComplete="off" />
                </label>
                <label className="field">
                  <span>Position as printed</span>
                  <input value={draft[key].position} onChange={(event) => setSigner(key, 'position', event.target.value)} maxLength={120} placeholder={signatoryLabel[key]} />
                </label>
              </div>
            </fieldset>
          ))}
          <div className="form-actions">
            <button className="button" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save signatories'}</button>
            {dirty && <button className="button button-outline" type="button" onClick={() => { setDirty(false); setDraft(signatories); }}>Discard changes</button>}
          </div>
        </form>
      </section>

      <section className="panel" aria-labelledby="chains-title">
        <header className="panel-header">
          <div>
            <h3 id="chains-title">Who signs which form</h3>
            <p className="muted">The form follows each person's leave settings and the number of days.</p>
          </div>
        </header>
        <div className="table-scroll">
          <table>
            <thead><tr><th scope="col">Form</th><th scope="col">7.A Certifies</th><th scope="col">7.B Recommends</th><th scope="col">7.C/D Approves</th></tr></thead>
            <tbody>
              {CHAINS.map((chain) => (
                <tr key={chain.form}>
                  <th scope="row">{chain.form}</th>
                  <td>{nameOf(chain.certify)}</td>
                  <td>{nameOf(chain.recommend)}</td>
                  <td>{nameOf(chain.approve)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
