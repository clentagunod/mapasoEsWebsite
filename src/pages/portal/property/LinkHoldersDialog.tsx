import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { PropertyItem } from '../../../features/property/types';
import { planHolderLinks, type LinkPlan, type NameCount, type StaffAccount } from '../../../lib/propertyHolders';
import { savePropertyLinks, type PropertyActor } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { auditPropertyBatch } from './propertyAudit';

interface LinkHoldersDialogProps {
  open: boolean;
  items: PropertyItem[];
  /** null while the staff list loads or when it failed. */
  accounts: StaffAccount[] | null;
  actor: PropertyActor;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Names listed before "and N more". */
const SHOWN = 30;

function NameList({ names }: { names: NameCount[] }) {
  return (
    <ul>
      {names.slice(0, SHOWN).map((entry) => <li key={entry.name}>{entry.name} <span className="muted">({entry.count} item{entry.count === 1 ? '' : 's'})</span></li>)}
      {names.length > SHOWN && <li className="muted">and {names.length - SHOWN} more</li>}
    </ul>
  );
}

/**
 * Links holder names in the register to staff accounts, so each teacher can see their
 * items. Shows what will change and what could not be matched; saves only on confirm.
 */
export function LinkHoldersDialog({ open, items, accounts, actor, onSaved, onClose }: LinkHoldersDialogProps) {
  const dialog = useModalDialog(open);
  // Frozen while saving: each saved batch updates the live register and would shrink the plan mid-save.
  const [saving, setSaving] = useState<{ plan: LinkPlan; saved: number } | null>(null);
  const [error, setError] = useState('');
  const live = useMemo(() => (open && accounts ? planHolderLinks(items, accounts) : null), [open, items, accounts]);
  const plan = saving?.plan ?? live;

  useEffect(() => { if (open) { setSaving(null); setError(''); } }, [open]);

  async function save() {
    if (!live?.changes.length) return;
    const frozen = live;
    setError(''); setSaving({ plan: frozen, saved: 0 });
    try {
      await savePropertyLinks(frozen.changes, actor, (saved) => setSaving({ plan: frozen, saved }));
      auditPropertyBatch('PROPERTY_UPDATE', frozen.changes.length);
      onSaved(`${frozen.changes.length} item${frozen.changes.length === 1 ? '' : 's'} linked to staff accounts.`);
      onClose();
    } catch (err) {
      // Saved batches stay saved; opening the dialog again plans only what is left.
      setError(`${errorText(err, 'Linking stopped.')} Items saved before the error stay linked. Open this again to finish.`);
      setSaving(null);
    }
  }

  const busy = Boolean(saving);
  const count = plan?.changes.length ?? 0;

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby="property-link-title" onClose={() => { if (open) onClose(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <div className="property-import">
        <header className="modal-header">
          <div>
            <h2 id="property-link-title">Link to staff accounts</h2>
            <p className="modal-context">Teachers see only the items linked to their account</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} disabled={busy}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          {!accounts ? (
            <p className="alert alert-warning"><Icon name="alert" size={18} /><span>The staff accounts are not loaded. Reload the page and try again.</span></p>
          ) : plan && (
            <>
              <p className="field-hint">
                Each holder name is matched to a staff account, ignoring capitals, dots, commas and the middle initial,
                so "DELA CRUZ, JUAN D." matches Juan D. Dela Cruz. Items issued or transferred from now on are linked when saved.
              </p>
              <dl className="property-import-counts">
                <div><dt>Items to link or update</dt><dd>{count}</dd></div>
                <div><dt>Names with no account</dt><dd>{plan.unmatched.length}</dd></div>
                <div><dt>Names that fit two accounts</dt><dd>{plan.ambiguous.length}</dd></div>
              </dl>
              {!count && !busy && <p className="alert alert-success"><Icon name="check" size={18} /><span>Every item that can be matched is already linked.</span></p>}
              {plan.ambiguous.length > 0 && (
                <div className="alert alert-warning">
                  <Icon name="alert" size={18} />
                  <span>
                    These names fit more than one account, so they stay unlinked. Edit the items and use each person's full name with the middle initial:{' '}
                    {plan.ambiguous.slice(0, SHOWN).map((entry) => `${entry.name} (${entry.count})`).join(', ')}
                    {plan.ambiguous.length > SHOWN ? `, and ${plan.ambiguous.length - SHOWN} more.` : '.'}
                  </span>
                </div>
              )}
              {plan.unmatched.length > 0 && (
                <details className="property-import-warnings">
                  <summary>{plan.unmatched.length} name{plan.unmatched.length === 1 ? '' : 's'} with no staff account</summary>
                  <p className="field-hint">Offices stay unlinked. For a staff member, edit the item and pick their name from the suggestions.</p>
                  <NameList names={plan.unmatched} />
                </details>
              )}
              {saving && (
                <p className="panel-empty" role="status">
                  <span className="spinner spinner-small" aria-hidden="true" /> Saving {saving.saved} of {count}…
                </p>
              )}
            </>
          )}
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="button" type="button" onClick={() => void save()} disabled={busy || !count}>
            {busy ? 'Saving…' : `Save links${count ? ` (${count})` : ''}`}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
