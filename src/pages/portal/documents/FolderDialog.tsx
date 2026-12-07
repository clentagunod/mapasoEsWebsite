import { useEffect, useRef } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { DOCUMENT_TYPES } from '../../../lib/documentNaming';
import type { FolderDraft } from './shared';

interface FolderDialogProps {
  open: boolean;
  editing: boolean;
  /** Context line under the title, e.g. who an HR folder belongs to. */
  context?: string;
  /** Shows the required-report settings (School Reports folders). */
  withRequirement?: boolean;
  draft: FolderDraft;
  setDraft: (update: (draft: FolderDraft) => FolderDraft) => void;
  error: string;
  busy: boolean;
  onSubmit: () => void;
  onClose: () => void;
}

export function FolderDialog({ open, editing, context, withRequirement = false, draft, setDraft, error, busy, onSubmit, onClose }: FolderDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const field = <K extends keyof FolderDraft>(key: K, value: FolderDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const toggleType = (id: string, checked: boolean) =>
    setDraft((current) => ({ ...current, types: checked ? [...current.types, id] : current.types.filter((type) => type !== id) }));

  return (
    <dialog ref={dialog} className="modal" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
        <header className="modal-header">
          <div>
            <h2>{editing ? 'Edit folder' : 'New folder'}</h2>
            {context && <p className="modal-context">{context}</p>}
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>

        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <div className="form-row">
            <label className="field grow">
              <span>Folder name</span>
              <input value={draft.name} onChange={(event) => field('name', event.target.value)} maxLength={80} required />
            </label>
            <label className="field">
              <span>Color</span>
              <input type="color" value={draft.color} onChange={(event) => field('color', event.target.value)} />
            </label>
          </div>
          <label className="field">
            <span>Google Drive folder link</span>
            <input type="url" value={draft.link} onChange={(event) => field('link', event.target.value)} placeholder="https://drive.google.com/drive/folders/…" required />
          </label>
          <label className="field">
            <span>File naming pattern <small>Optional</small></span>
            <input value={draft.pattern} onChange={(event) => field('pattern', event.target.value)} placeholder="{schoolName}_{teacherName}" />
            <small className="field-hint">Put each part in braces, separated by any character.</small>
          </label>
          <fieldset className="field checkbox-group">
            <legend>Accepted file types <small>Leave all unchecked to accept any type</small></legend>
            <div>
              {DOCUMENT_TYPES.map((type) => (
                <label key={type.id} className="checkbox">
                  <input type="checkbox" checked={draft.types.includes(type.id)} onChange={(event) => toggleType(type.id, event.target.checked)} />
                  {type.label}
                </label>
              ))}
            </div>
          </fieldset>

          {withRequirement && (
            <fieldset className="form-section">
              <legend>Required report</legend>
              <label className="checkbox">
                <input type="checkbox" checked={draft.required} onChange={(event) => field('required', event.target.checked)} />
                Every expected staff member must submit to this folder
              </label>
              {draft.required && (
                <>
                  <fieldset className="field">
                    <legend>Required of</legend>
                    <label className="checkbox">
                      <input type="radio" name="required-for" checked={draft.requiredFor === 'teachers'} onChange={() => field('requiredFor', 'teachers')} />
                      Teachers
                    </label>
                    <label className="checkbox">
                      <input type="radio" name="required-for" checked={draft.requiredFor === 'all'} onChange={() => field('requiredFor', 'all')} />
                      All staff, including school administrators
                    </label>
                  </fieldset>
                  <div className="form-grid">
                    <label className="field">
                      <span>Uploads count from <small>Blank counts every upload</small></span>
                      <input type="date" value={draft.periodStart} onChange={(event) => field('periodStart', event.target.value)} />
                    </label>
                    <label className="field">
                      <span>Due date <small>Optional</small></span>
                      <input type="date" value={draft.dueDate} min={draft.periodStart || undefined} onChange={(event) => field('dueDate', event.target.value)} />
                    </label>
                  </div>
                  <p className="field-hint">For the next period, move both dates forward. Earlier uploads stay in the folder but no longer count.</p>
                </>
              )}
            </fieldset>
          )}
        </div>

        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save folder'}</button>
        </footer>
      </form>
    </dialog>
  );
}
