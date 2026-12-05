import { useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import {
  DASHBOARD_RECENT_COUNTS, LEAVE_PAGE_SIZES, LEAVE_STATUS_FILTERS, type PortalPreferences,
} from '../../features/auth/types';
import { usePortalPreferences } from '../../lib/usePortalPreferences';

const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
const samePreferences = (a: PortalPreferences, b: PortalPreferences) =>
  a.leaveStatusFilter === b.leaveStatusFilter && a.leavePageSize === b.leavePageSize && a.dashboardRecentCount === b.dashboardRecentCount;

/** Personal portal preferences, saved to users/{uid}/preferences/portal. */
export function PreferencesPanel({ uid }: { uid: string }) {
  const { preferences, loading, error: loadError, save } = usePortalPreferences(uid);
  // null until the user changes something, so live updates show while untouched.
  const [draft, setDraft] = useState<PortalPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const shown = draft ?? preferences;
  const changed = draft !== null && !samePreferences(draft, preferences);
  const set = <K extends keyof PortalPreferences>(key: K, value: PortalPreferences[K]) => {
    setDraft({ ...shown, [key]: value }); setNotice('');
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await save(draft);
      setDraft(null);
      setNotice('Your preferences were saved.');
    } catch (err) { setError(errorText(err, 'Could not save your preferences.')); }
    finally { setBusy(false); }
  }

  return (
    <section className="panel settings-panel" role="tabpanel" id="panel-preferences" aria-labelledby="tab-preferences">
      <header className="panel-header">
        <div>
          <h2>Preferences</h2>
          <p className="muted">These apply to your account on any device.</p>
        </div>
      </header>
      {loadError && (
        <p className="alert alert-warning" role="status">
          <Icon name="alert" size={18} /><span>Your saved preferences could not be loaded, so the defaults are shown. {loadError}</span>
        </p>
      )}
      {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
      {notice && <p className="alert alert-success" role="status"><Icon name="check" size={18} /><span>{notice}</span></p>}
      {loading ? (
        <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> Loading your preferences…</p>
      ) : (
        <form className="settings-form" onSubmit={(event) => void submit(event)}>
          <label className="field">
            <span>Leave list starts with</span>
            <select
              value={shown.leaveStatusFilter}
              onChange={(event) => set('leaveStatusFilter', event.target.value as PortalPreferences['leaveStatusFilter'])}
            >
              {LEAVE_STATUS_FILTERS.map((status) => <option key={status} value={status}>{status ? `${status} only` : 'All statuses'}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Leave applications per page</span>
            <select value={shown.leavePageSize} onChange={(event) => set('leavePageSize', Number(event.target.value) as PortalPreferences['leavePageSize'])}>
              {LEAVE_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Dashboard recent activity items</span>
            <select
              value={shown.dashboardRecentCount}
              onChange={(event) => set('dashboardRecentCount', Number(event.target.value) as PortalPreferences['dashboardRecentCount'])}
            >
              {DASHBOARD_RECENT_COUNTS.map((count) => <option key={count} value={count}>{count}</option>)}
            </select>
          </label>
          <div className="form-actions">
            {changed && <button className="button button-outline" type="button" disabled={busy} onClick={() => setDraft(null)}>Discard</button>}
            <button className="button" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save preferences'}</button>
          </div>
        </form>
      )}
    </section>
  );
}
