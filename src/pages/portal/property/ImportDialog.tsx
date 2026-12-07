import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { PropertyItem } from '../../../features/property/types';
import { readPropertyWorkbook } from '../../../lib/propertyExcel';
import { importPropertyItems, type PropertyActor } from '../../../lib/propertyStore';
import { planImport, type ImportPlan } from '../../../lib/propertyValidation';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { auditPropertyBatch } from './propertyAudit';

interface ImportDialogProps {
  open: boolean;
  items: PropertyItem[];
  actor: PropertyActor;
  onSaved: (message: string) => void;
  onClose: () => void;
}

/** Largest file accepted. The reference register is well under 1 MB. */
const MAX_BYTES = 10 * 1024 * 1024;
/** Problems listed in the preview before "and N more". */
const SHOWN = 8;

type Stage = { step: 'pick' } | { step: 'reading'; name: string } | { step: 'preview'; name: string; sheet: string; plan: ImportPlan }
  | { step: 'saving'; name: string; plan: ImportPlan; saved: number };

/** Imports an RPCSP register in the ENTRY_DATA layout of properties.xlsx. Duplicates are skipped, never overwritten. */
export function ImportDialog({ open, items, actor, onSaved, onClose }: ImportDialogProps) {
  const dialog = useModalDialog(open);
  const [stage, setStage] = useState<Stage>({ step: 'pick' });
  const [error, setError] = useState('');

  useEffect(() => { if (open) { setStage({ step: 'pick' }); setError(''); } }, [open]);

  async function read(file: File | undefined) {
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) { setError('Choose an Excel workbook (.xlsx). Save older .xls files as .xlsx first.'); return; }
    if (file.size > MAX_BYTES) { setError('This file is larger than 10 MB.'); return; }
    setError(''); setStage({ step: 'reading', name: file.name });
    try {
      const result = await readPropertyWorkbook(await file.arrayBuffer());
      setStage({ step: 'preview', name: file.name, sheet: result.sheetName, plan: planImport(result.rows, items) });
    } catch (err) {
      setError(errorText(err, 'Could not read the file.'));
      setStage({ step: 'pick' });
    }
  }

  async function save() {
    if (stage.step !== 'preview' || !stage.plan.fresh.length) return;
    const { name, plan } = stage;
    setError(''); setStage({ step: 'saving', name, plan, saved: 0 });
    try {
      const count = await importPropertyItems(plan.fresh.map((row) => row.draft), actor, (saved) => setStage({ step: 'saving', name, plan, saved }));
      auditPropertyBatch('PROPERTY_IMPORT', count);
      onSaved(`${count} item${count === 1 ? '' : 's'} imported from ${name}.${plan.duplicates.length ? ` ${plan.duplicates.length} already in the register were skipped.` : ''}`);
      onClose();
    } catch (err) {
      // Batches already saved stay saved. Reading the file again re-plans against the live
      // register, so those rows then count as duplicates instead of being added twice.
      setError(`${errorText(err, 'The import stopped.')} Items saved before the error stay in the register. Choose the file again to add the rest.`);
      setStage({ step: 'pick' });
    }
  }

  const busy = stage.step === 'reading' || stage.step === 'saving';
  const plan = stage.step === 'preview' || stage.step === 'saving' ? stage.plan : null;

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby="property-import-title" onClose={() => { if (open) onClose(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <div className="property-import">
        <header className="modal-header">
          <div>
            <h2 id="property-import-title">Import items</h2>
            <p className="modal-context">From a register in the ENTRY_DATA layout of properties.xlsx</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose} disabled={busy}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          {stage.step === 'pick' && (
            <label className="field">
              <span>Excel file <small>.xlsx, header row with "Article" and "Item Description"</small></span>
              <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void read(event.target.files?.[0])} />
            </label>
          )}
          {stage.step === 'reading' && (
            <p className="panel-empty" role="status"><span className="spinner spinner-small" aria-hidden="true" /> Reading {stage.name}…</p>
          )}

          {plan && (
            <>
              <p className="muted">{stage.step === 'preview' ? `Sheet ${stage.sheet} of ${stage.name}` : stage.step === 'saving' ? stage.name : ''}</p>
              <dl className="property-import-counts">
                <div><dt>New items</dt><dd>{plan.fresh.length}</dd></div>
                <div><dt>Already in the register</dt><dd>{plan.duplicates.length}</dd></div>
                <div><dt>Can't be imported</dt><dd>{plan.invalid.length}</dd></div>
              </dl>
              {plan.duplicates.length > 0 && (
                <p className="field-hint">
                  Rows whose property number is already in the register are skipped, so importing the same file twice adds nothing.
                  {' '}{plan.duplicates.slice(0, SHOWN).map((row) => `${row.propertyNo} (row ${row.row})`).join(', ')}
                  {plan.duplicates.length > SHOWN ? `, and ${plan.duplicates.length - SHOWN} more.` : '.'}
                </p>
              )}
              {plan.invalid.length > 0 && (
                <div className="alert alert-warning">
                  <Icon name="alert" size={18} />
                  <span>
                    These rows are skipped: {plan.invalid.slice(0, SHOWN).map((row) => `row ${row.row} (${row.problems.join(', ')})`).join('; ')}
                    {plan.invalid.length > SHOWN ? `; and ${plan.invalid.length - SHOWN} more.` : '.'}
                  </span>
                </div>
              )}
              {plan.warnings.length > 0 && (
                <details className="property-import-warnings">
                  <summary>{plan.warnings.length} note{plan.warnings.length === 1 ? '' : 's'} about the values read</summary>
                  <ul>{plan.warnings.slice(0, 50).map((warning, index) => <li key={index}>Row {warning.row}: {warning.message}</li>)}</ul>
                </details>
              )}
              {stage.step === 'saving' && (
                <p className="panel-empty" role="status">
                  <span className="spinner spinner-small" aria-hidden="true" /> Saving {stage.saved} of {plan.fresh.length}…
                </p>
              )}
            </>
          )}
        </div>
        <footer className="modal-footer">
          {stage.step === 'preview' && (
            <button className="button button-outline" type="button" onClick={() => setStage({ step: 'pick' })}>Choose another file</button>
          )}
          <button className="button button-outline" type="button" onClick={onClose} disabled={busy}>Cancel</button>
          {plan && (
            <button className="button" type="button" onClick={() => void save()} disabled={busy || !plan.fresh.length}>
              {stage.step === 'saving' ? 'Importing…' : `Import ${plan.fresh.length} item${plan.fresh.length === 1 ? '' : 's'}`}
            </button>
          )}
        </footer>
      </div>
    </dialog>
  );
}
