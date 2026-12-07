import { useEffect, useId, useMemo, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { config } from '../../../config/config';
import {
  PROPERTY_CONDITIONS, PROPERTY_SOURCES, blankPropertyDraft,
  type PropertyCondition, type PropertyDraft, type PropertyItem, type PropertySource,
} from '../../../features/property/types';
import { filterOptions, nextPropertyNo, propertyNoPrefix } from '../../../lib/propertySearch';
import { createPropertyItem, statusForHolder, updatePropertyItem, type PropertyActor } from '../../../lib/propertyStore';
import { cleanDraft, draftProblem } from '../../../lib/propertyValidation';
import { schoolName } from '../../../lib/school';
import { errorText } from '../documents/shared';
import { useModalDialog } from '../leave/shared';
import { HolderFields } from './HolderFields';
import { auditProperty } from './propertyAudit';
import type { PropertyPerson } from './usePropertyData';

interface ItemFormDialogProps {
  open: boolean;
  /** Item being edited, or null to add one. */
  editing: PropertyItem | null;
  items: PropertyItem[];
  people: PropertyPerson[];
  actor: PropertyActor;
  onSaved: (message: string) => void;
  onClose: () => void;
}

function draftOf(item: PropertyItem): PropertyDraft {
  const { id: _id, history: _history, createdAt: _createdAt, createdBy: _createdBy, updatedAt: _updatedAt, updatedBy: _updatedBy, ...draft } = item;
  return draft;
}

/** Adds an item to the register or edits one. Returns, transfers and disposals have their own dialogs. */
export function ItemFormDialog({ open, editing, items, people, actor, onSaved, onClose }: ItemFormDialogProps) {
  const dialog = useModalDialog(open);
  const ids = useId();
  const [draft, setDraft] = useState<PropertyDraft>(blankPropertyDraft);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const suggestions = useMemo(() => ({
    article: filterOptions(items, 'article'), propertyType: filterOptions(items, 'propertyType'),
    description: filterOptions(items, 'description'),
  }), [items]);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) { setDraft(draftOf(editing)); return; }
    const propertyNo = nextPropertyNo(items, propertyNoPrefix(schoolName, config.school.id));
    setDraft({ ...blankPropertyDraft(), propertyNo, icsNo: propertyNo });
    // Only when the dialog opens, so live updates don't reset what is typed.
  }, [open, editing?.id]);

  const set = <K extends keyof PropertyDraft>(key: K, value: PropertyDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  // Returned and disposed items change holder through their own steps.
  const holderEditable = !editing || editing.status === 'issued' || editing.status === 'available';

  async function submit() {
    const clean = cleanDraft(draft);
    if (holderEditable) clean.status = statusForHolder(clean.holder);
    if (!clean.icsNo) clean.icsNo = clean.propertyNo;
    const problem = draftProblem(clean, items, editing?.id);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      if (editing) {
        await updatePropertyItem(editing, clean, actor);
        auditProperty('PROPERTY_UPDATE', editing.id, clean, editing);
        onSaved(`${clean.propertyNo} saved.`);
      } else {
        const id = await createPropertyItem(clean, actor);
        auditProperty('PROPERTY_ADD', id, clean);
        onSaved(`${clean.propertyNo} added to the register.`);
      }
      onClose();
    } catch (err) {
      setError(errorText(err, 'Could not save the item.'));
    } finally {
      setBusy(false);
    }
  }

  const listFor = (key: keyof typeof suggestions) => (
    <datalist id={`${ids}-${key}`}>{suggestions[key].map((value) => <option key={value} value={value} />)}</datalist>
  );

  return (
    <dialog ref={dialog} className="modal modal-wide" aria-labelledby={`${ids}-title`} onClose={() => { if (open) onClose(); }}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        <header className="modal-header">
          <div>
            <h2 id={`${ids}-title`}>{editing ? 'Edit item' : 'Add item'}</h2>
            <p className="modal-context">{editing ? editing.propertyNo : 'A new row in the property register'}</p>
          </div>
          <button className="icon-button" type="button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>
        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}

          <fieldset className="form-section">
            <legend>Reference</legend>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>Property No.</span>
                <input value={draft.propertyNo} onChange={(event) => set('propertyNo', event.target.value)} maxLength={60} required />
              </label>
              <label className="field">
                <span>ICS/RRSP No. <small>Same if blank</small></span>
                <input value={draft.icsNo} onChange={(event) => set('icsNo', event.target.value)} maxLength={60} />
              </label>
              <label className="field">
                <span>Serial number</span>
                <input value={draft.serialNo} onChange={(event) => set('serialNo', event.target.value)} maxLength={80} />
              </label>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Item</legend>
            <div className="form-grid">
              <label className="field">
                <span>Article</span>
                <input value={draft.article} onChange={(event) => set('article', event.target.value)} list={`${ids}-article`} maxLength={120} required />
                {listFor('article')}
              </label>
              <label className="field">
                <span>Type of property</span>
                <input value={draft.propertyType} onChange={(event) => set('propertyType', event.target.value)} list={`${ids}-propertyType`} maxLength={120} placeholder="e.g. IT Equipment" />
                {listFor('propertyType')}
              </label>
            </div>
            <label className="field">
              <span>Item description <small>Brand, model</small></span>
              <input value={draft.description} onChange={(event) => set('description', event.target.value)} list={`${ids}-description`} maxLength={300} />
              {listFor('description')}
            </label>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>Date acquired</span>
                <input type="date" value={draft.acquiredOn} onChange={(event) => set('acquiredOn', event.target.value)} />
              </label>
              <label className="field">
                <span>Estimated useful life</span>
                <input value={draft.usefulLife} onChange={(event) => set('usefulLife', event.target.value)} maxLength={40} placeholder="e.g. 5 years" />
              </label>
              <label className="field">
                <span>Transferred/Donated</span>
                <select value={draft.source} onChange={(event) => set('source', event.target.value as PropertySource | '')}>
                  <option value="">Not recorded</option>
                  {PROPERTY_SOURCES.map((source) => <option key={source} value={source}>{source}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Condition</span>
                <select value={draft.condition} onChange={(event) => set('condition', event.target.value as PropertyCondition)}>
                  {PROPERTY_CONDITIONS.map((condition) => <option key={condition} value={condition}>{condition}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Quantity</span>
                <input type="number" min="1" step="1" inputMode="numeric" value={draft.quantity || ''} onChange={(event) => set('quantity', Number(event.target.value))} required />
              </label>
              <label className="field">
                <span>Unit</span>
                <input value={draft.unit} onChange={(event) => set('unit', event.target.value)} maxLength={20} />
              </label>
              <label className="field">
                <span>Amount (unit cost)</span>
                <input type="number" min="0" step="0.01" inputMode="decimal" value={draft.unitCost || ''} onChange={(event) => set('unitCost', Number(event.target.value))} />
              </label>
            </div>
          </fieldset>

          {holderEditable ? (
            <fieldset className="form-section">
              <legend>Issued to</legend>
              <HolderFields value={draft.holder} people={people} onChange={(holder) => set('holder', holder)} />
              <label className="field">
                <span>Date issued</span>
                <input type="date" value={draft.issuedOn} onChange={(event) => set('issuedOn', event.target.value)} />
              </label>
            </fieldset>
          ) : (
            <p className="alert alert-info"><Icon name="info" size={18} /><span>This item is {editing?.status}. Use the steps in its details to transfer or dispose of it.</span></p>
          )}

          <fieldset className="form-section">
            <legend>Documents</legend>
            <div className="form-grid form-grid-3">
              <label className="field">
                <span>RIS No.</span>
                <input value={draft.documents.ris} onChange={(event) => set('documents', { ...draft.documents, ris: event.target.value })} maxLength={60} />
              </label>
              <label className="field">
                <span>ICS No.</span>
                <input value={draft.documents.ics} onChange={(event) => set('documents', { ...draft.documents, ics: event.target.value })} maxLength={60} />
              </label>
              <label className="field">
                <span>PAR No.</span>
                <input value={draft.documents.par} onChange={(event) => set('documents', { ...draft.documents, par: event.target.value })} maxLength={60} />
              </label>
            </div>
          </fieldset>

          <label className="field">
            <span>Remarks <small>Optional</small></span>
            <input value={draft.remarks} onChange={(event) => set('remarks', event.target.value)} maxLength={500} />
          </label>
        </div>
        <footer className="modal-footer">
          <button className="button button-outline" type="button" onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save item' : 'Add item'}</button>
        </footer>
      </form>
    </dialog>
  );
}
