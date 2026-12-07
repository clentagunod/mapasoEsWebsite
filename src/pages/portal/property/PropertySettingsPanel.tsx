import { useEffect, useState } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { Holder, PropertySettings } from '../../../features/property/types';
import { recordAuditEvent } from '../../../lib/auditService';
import { savePropertySettings } from '../../../lib/propertyStore';
import { errorText } from '../documents/shared';

interface PropertySettingsPanelProps {
  settings: PropertySettings;
  saved: boolean;
  actorUid: string;
  onSaved: (message: string) => void;
}

type TextKey = 'entityName' | 'fundCluster' | 'division' | 'office' | 'risPurpose' | 'storagePlace';
type PersonKey = 'custodian' | 'schoolHead';

const TEXT_FIELDS: { key: TextKey; label: string; hint: string; max: number }[] = [
  { key: 'entityName', label: 'Entity name', hint: 'e.g. MAPASO ELEMENTARY SCHOOL', max: 160 },
  { key: 'fundCluster', label: 'Fund cluster', hint: 'Left blank prints a line to fill in', max: 60 },
  { key: 'division', label: 'Division', hint: 'Printed on the RIS, e.g. DAVAO DE ORO', max: 120 },
  { key: 'office', label: 'Office', hint: 'Printed on the RIS', max: 160 },
  { key: 'risPurpose', label: 'RIS purpose', hint: 'e.g. For instruction.', max: 300 },
  { key: 'storagePlace', label: 'Place of storage', hint: 'Printed on the WMR. Left blank prints a line', max: 160 },
];
const PEOPLE: { key: PersonKey; label: string; hint: string }[] = [
  { key: 'custodian', label: 'Property custodian', hint: 'Issued by on the RIS, Received from on the ICS, Certified correct on the WMR, Prepared by on the register' },
  { key: 'schoolHead', label: 'School head', hint: 'Approved by on the RIS, Disposal approved on the WMR, Noted by on the register' },
];

/** Names and headings printed on the RIS, ICS, WMR and the exported register. */
export function PropertySettingsPanel({ settings, saved, actorUid, onSaved }: PropertySettingsPanelProps) {
  const [draft, setDraft] = useState(settings);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Show changes saved by another admin unless this one has started typing.
  useEffect(() => { if (!dirty) setDraft(settings); }, [settings, dirty]);

  const setText = (key: TextKey, value: string) => { setDirty(true); setDraft((current) => ({ ...current, [key]: value })); };
  const setPerson = (key: PersonKey, field: keyof Holder, value: string) => {
    setDirty(true);
    setDraft((current) => ({ ...current, [key]: { ...current[key], [field]: value } }));
  };

  async function submit() {
    const clean: PropertySettings = { ...draft };
    for (const { key, max } of TEXT_FIELDS) clean[key] = draft[key].trim().slice(0, max);
    for (const { key } of PEOPLE) clean[key] = { name: draft[key].name.trim().slice(0, 120), position: draft[key].position.trim().slice(0, 120) };
    setBusy(true); setError('');
    try {
      await savePropertySettings(clean, actorUid);
      const changed: string[] = [...TEXT_FIELDS, ...PEOPLE].map(({ key }) => key)
        .filter((key) => JSON.stringify(clean[key]) !== JSON.stringify(settings[key]));
      void recordAuditEvent('PROPERTY_SETTINGS_UPDATE', { sheet: 'propertySettings', recordId: 'property', newValue: { changed } });
      setDirty(false);
      onSaved('Property settings saved. New printouts use these names.');
    } catch (err) {
      setError(errorText(err, 'Could not save the settings.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="property-settings-title">
      <header className="panel-header">
        <div>
          <h3 id="property-settings-title">Printed names and headings</h3>
          <p className="muted">Used on the RIS, ICS, WMR and the exported register.</p>
        </div>
      </header>
      <form className="signatory-form" onSubmit={(event) => { event.preventDefault(); void submit(); }} noValidate>
        {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
        {!saved && (
          <p className="alert alert-info"><Icon name="info" size={18} /><span>Not saved yet. The names below come from the leave form signatories. Check them and save.</span></p>
        )}
        <div className="form-grid">
          {TEXT_FIELDS.map(({ key, label, hint, max }) => (
            <label className="field" key={key}>
              <span>{label} <small>{hint}</small></span>
              <input value={draft[key]} onChange={(event) => setText(key, event.target.value)} maxLength={max} />
            </label>
          ))}
        </div>
        {PEOPLE.map(({ key, label, hint }) => (
          <fieldset className="form-section" key={key}>
            <legend>{label}</legend>
            <p className="field-hint">{hint}</p>
            <div className="form-grid">
              <label className="field">
                <span>Name</span>
                <input value={draft[key].name} onChange={(event) => setPerson(key, 'name', event.target.value)} maxLength={120} autoComplete="off" />
              </label>
              <label className="field">
                <span>Position as printed</span>
                <input value={draft[key].position} onChange={(event) => setPerson(key, 'position', event.target.value)} maxLength={120} />
              </label>
            </div>
          </fieldset>
        ))}
        <div className="form-actions">
          <button className="button" disabled={busy || (!dirty && saved)}>{busy ? 'Saving…' : 'Save settings'}</button>
          {dirty && <button className="button button-outline" type="button" onClick={() => { setDirty(false); setDraft(settings); }}>Discard changes</button>}
        </div>
      </form>
    </section>
  );
}
