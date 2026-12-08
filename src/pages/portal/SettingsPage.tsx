import { useEffect, useRef, useState, type FormEvent } from 'react';
import { sendPasswordResetEmail, updateProfile } from 'firebase/auth';
import { Icon, type IconName } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { useAuth } from '../../features/auth/AuthContext';
import type { SessionActivity, UserRole } from '../../features/auth/types';
import { listManagedUsers, manageUser, updateOwnUsername, type ManagedUser, type UserInput } from '../../lib/adminService';
import { recordAuditEvent } from '../../lib/auditService';
import { auth } from '../../lib/firebase';
import { NAME_PART_MAX, cleanNameParts, composeFullName, guessNameParts, middleNameField, nameError, type NameParts } from '../../lib/personName';
import { watchSessions } from '../../lib/userStore';
import { PreferencesPanel } from './PreferencesPanel';

const blank: UserInput = { firstName: '', middleName: '', middleInitial: '', lastName: '', email: '', role: 'teacher', designation: [''] };
/** The form edits the middle name field only; the initial is worked out from it on save. */
const editableName = (parts: NameParts): NameParts => ({ ...parts, middleName: middleNameField(parts), middleInitial: '' });
const isPrivileged = (role?: UserRole) => role === 'school_admin' || role === 'developer';
const roleName = (role: UserRole) => (role === 'school_admin' ? 'Admin' : role === 'developer' ? 'Developer' : 'Teacher');
const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
const lastActiveFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

type SettingsTab = 'account' | 'preferences' | 'admin';
type Banner = { kind: 'warning' | 'error'; title: string; message: string };

function Toast({ title, message, onDismiss }: { title: string; message: string; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss.current(), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-icon"><Icon name="check" size={18} /></span>
      <div><strong>{title}</strong><p>{message}</p></div>
      <button type="button" className="icon-button" onClick={onDismiss}><Icon name="close" size={16} label="Dismiss" /></button>
    </div>
  );
}

interface UserEditorProps {
  open: boolean;
  editing: ManagedUser | null;
  draft: UserInput;
  setDraft: (draft: UserInput) => void;
  canAssignDeveloper: boolean;
  error: string;
  busy: boolean;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}

function UserEditor({ open, editing, draft, setDraft, canAssignDeveloper, error, busy, onSubmit, onClose }: UserEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  const designations = draft.designation.length ? draft.designation : [''];
  const setDesignation = (index: number, value: string) =>
    setDraft({ ...draft, designation: designations.map((item, itemIndex) => (itemIndex === index ? value : item)) });

  return (
    <dialog ref={dialog} className="modal modal-wide" onClose={() => { if (open) onClose(); }}>
      <form onSubmit={onSubmit}>
        <header className="modal-header">
          <h2>{editing ? `Edit ${editing.displayName}` : 'Add a user'}</h2>
          <button type="button" className="icon-button" onClick={onClose}><Icon name="close" label="Close" /></button>
        </header>

        <div className="modal-body">
          {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
          <div className="form-grid">
            <fieldset className="field span-2">
              <legend>Name</legend>
              <div className="form-grid form-grid-3">
                <label className="field">
                  <span>First name</span>
                  <input
                    value={draft.firstName}
                    onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                    required
                    maxLength={NAME_PART_MAX}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>Middle name <small>Optional</small></span>
                  <input
                    value={draft.middleName}
                    onChange={(e) => setDraft({ ...draft, middleName: e.target.value })}
                    maxLength={NAME_PART_MAX}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span>Last name</span>
                  <input
                    value={draft.lastName}
                    onChange={(e) => setDraft({ ...draft, lastName: e.target.value })}
                    required
                    maxLength={NAME_PART_MAX}
                    autoComplete="off"
                  />
                </label>
              </div>
              {editing?.nameParts && !editing.nameParts.middleName && editing.nameParts.middleInitial && (
                <p className="field-hint">This account has only a middle initial. Enter the full middle name so it prints on forms such as the leave application.</p>
              )}
              {editing && !editing.nameParts && (
                <p className="field-hint">This account was saved with one full name, so it was split automatically. Check each part before saving.</p>
              )}
              {(draft.firstName.trim() || draft.lastName.trim()) && (
                <p className="field-hint">Shown in the portal as <strong>{composeFullName(draft)}</strong></p>
              )}
            </fieldset>
            <label className="field">
              <span>Email</span>
              <input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} required autoComplete="off" />
            </label>
            <label className="field">
              <span>{editing ? 'New temporary password' : 'Temporary password'} {editing && <small>Leave blank to keep</small>}</span>
              <input
                type="password"
                value={draft.temporaryPassword ?? ''}
                onChange={(e) => setDraft({ ...draft, temporaryPassword: e.target.value })}
                minLength={8}
                maxLength={128}
                required={!editing}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>Role</span>
              <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as UserRole })}>
                <option value="teacher">Teacher — standard access</option>
                <option value="school_admin">Admin — full access</option>
                {canAssignDeveloper && <option value="developer">Developer — highest authority</option>}
              </select>
            </label>
            <label className="field">
              <span>Position <small>Optional</small></span>
              <input value={draft.position ?? ''} onChange={(e) => setDraft({ ...draft, position: e.target.value })} maxLength={120} placeholder="e.g. Teacher III" />
            </label>
            <label className="field">
              <span>Monthly salary <small>Optional, fills the leave form</small></span>
              <input value={draft.salary ?? ''} onChange={(e) => setDraft({ ...draft, salary: e.target.value })} maxLength={40} inputMode="decimal" placeholder="e.g. 30,024.00" autoComplete="off" />
            </label>
            <label className="field">
              <span>Advisory <small>Optional</small></span>
              <input value={draft.advisory ?? ''} onChange={(e) => setDraft({ ...draft, advisory: e.target.value })} maxLength={120} />
            </label>
            <label className="field span-2">
              <span>Profile photo path <small>Optional</small></span>
              <input value={draft.photoURL ?? ''} onChange={(e) => setDraft({ ...draft, photoURL: e.target.value })} placeholder="/assets/teacher-photo.png" />
            </label>

            <fieldset className="field span-2 designations">
              <legend>Designations <small>Optional</small></legend>
              {designations.map((designation, index) => (
                <div className="designation-row" key={index}>
                  <input
                    aria-label={`Designation ${index + 1}`}
                    value={designation}
                    maxLength={120}
                    placeholder="e.g. School ICT Coordinator"
                    onChange={(event) => setDesignation(index, event.target.value)}
                  />
                  {designations.length > 1 && (
                    <button
                      type="button"
                      className="icon-button icon-button-danger"
                      onClick={() => setDraft({ ...draft, designation: designations.filter((_, itemIndex) => itemIndex !== index) })}
                    >
                      <Icon name="trash" size={17} label={`Remove designation ${index + 1}`} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="button button-small button-soft"
                disabled={designations.length >= 20}
                onClick={() => setDraft({ ...draft, designation: [...designations, ''] })}
              >
                <Icon name="plus" size={16} /> Add designation
              </button>
            </fieldset>
          </div>
        </div>

        <footer className="modal-footer">
          <button className="button button-outline" type="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button className="button" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create account'}</button>
        </footer>
      </form>
    </dialog>
  );
}

export function SettingsPage() {
  const state = useAuth();
  const profile = state.status === 'signedIn' ? state.profile : null;
  const privileged = isPrivileged(profile?.role);
  const developer = profile?.role === 'developer';

  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [username, setUsername] = useState(profile?.displayName ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState<{ title: string; message: string } | null>(null);

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ManagedUser | null>(null);
  const [draft, setDraft] = useState<UserInput>(blank);
  const [editorError, setEditorError] = useState('');

  const [sessions, setSessions] = useState<Map<string, SessionActivity>>(() => new Map());
  const [sessionsError, setSessionsError] = useState('');

  async function refreshUsers() { setUsers(await listManagedUsers()); }
  useEffect(() => {
    if (privileged) refreshUsers().catch((err) => setBanner({ kind: 'error', title: 'Could not load accounts', message: errorText(err, 'Try reloading the page.') }));
  }, [privileged]);

  // Last-active times are informational, so a failure only shows a short note.
  useEffect(() => {
    if (!privileged || activeTab !== 'admin') return;
    setSessionsError('');
    try {
      return watchSessions(setSessions, (err) => setSessionsError(errorText(err, 'Last-active times could not be loaded.')));
    } catch (err) {
      setSessionsError(errorText(err, 'Last-active times could not be loaded.'));
      return undefined;
    }
  }, [privileged, activeTab]);

  function selectTab(tab: SettingsTab) {
    setActiveTab(tab); setError(''); setNotice(''); setBanner(null);
  }

  async function saveUsername(event: FormEvent) {
    event.preventDefault();
    if (!profile) return;
    const name = username.trim();
    setBusy(true); setError(''); setNotice('');
    try {
      await updateOwnUsername(profile.uid, name);
      if (auth?.currentUser) await updateProfile(auth.currentUser, { displayName: name });
      void recordAuditEvent('PROFILE_UPDATE', { sheet: 'users', recordId: profile.uid, oldValue: { name: profile.displayName }, newValue: { name } });
      setNotice('Your name was updated. It appears across the portal after your next sign-in.');
    } catch (err) { setError(errorText(err, 'Could not update your name.')); }
    finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!profile?.email || !auth) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await sendPasswordResetEmail(auth, profile.email);
      setNotice(`A password reset link was sent to ${profile.email}.`);
    } catch (err) { setError(errorText(err, 'Could not send the password reset email.')); }
    finally { setBusy(false); }
  }

  function openEditor(user?: ManagedUser) {
    setEditing(user ?? null);
    setEditorError(''); setBanner(null);
    setDraft(user
      ? { uid: user.uid, ...editableName(user.nameParts ?? guessNameParts(user.displayName)), email: user.email, role: user.role, photoURL: user.photoURL ?? '', position: user.position ?? '', salary: user.salary ?? '', advisory: user.advisory ?? '', designation: user.designation?.length ? [...user.designation] : [''] }
      : { ...blank, designation: [''] });
    setEditorOpen(true);
  }

  function closeEditor() { setEditorOpen(false); setEditing(null); setEditorError(''); }

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    const wasEditing = Boolean(editing);
    const problem = nameError(draft);
    if (problem) { setEditorError(problem); return; }
    const name = composeFullName(draft);
    const payload = { ...draft, ...cleanNameParts(draft), email: draft.email.trim(), designation: draft.designation.map((item) => item.trim()).filter(Boolean) };
    setBusy(true); setEditorError('');
    try {
      const result = await manageUser(wasEditing ? 'updateUser' : 'createUser', payload) as { auditWarning?: string } | undefined;
      closeEditor();
      const title = wasEditing ? 'Account updated' : 'Account created';
      const message = wasEditing ? `Changes to ${name} were saved.` : `${name} can now sign in.`;
      setToast({ title, message });
      if (result?.auditWarning) setBanner({ kind: 'warning', title, message: result.auditWarning });
      await refreshUsers().catch(() => setBanner({ kind: 'warning', title, message: 'The account list could not refresh. Reload the page to see the latest details.' }));
    } catch (err) {
      setEditorError(errorText(err, 'Could not save the account.'));
    } finally { setBusy(false); }
  }

  async function deleteSelected() {
    if (!profile) return;
    const ids = selected.filter((uid) => uid !== profile.uid);
    if (!ids.length) return;
    if (!window.confirm(`Permanently delete ${ids.length} account${ids.length === 1 ? '' : 's'}? They will no longer be able to sign in.`)) return;
    setBusy(true); setBanner(null);
    try {
      const result = await manageUser('deleteUsers', { userIds: ids }) as { deleted?: number; failed?: { uid: string; error: string }[]; auditWarnings?: string[] } | undefined;
      const deleted = result?.deleted ?? ids.length;
      const failed = result?.failed ?? [];
      const warnings = result?.auditWarnings ?? [];
      const failedIds = new Set(failed.map((item) => item.uid));
      setSelected((current) => current.filter((uid) => failedIds.has(uid)));
      if (deleted > 0) setToast({ title: 'Accounts deleted', message: `${deleted} account${deleted === 1 ? '' : 's'} deleted.` });
      if (failed.length) {
        const nameOf = (uid: string) => users.find((user) => user.uid === uid)?.displayName || uid;
        setBanner({ kind: deleted ? 'warning' : 'error', title: `${failed.length} account${failed.length === 1 ? '' : 's'} could not be removed`, message: failed.map((item) => `${nameOf(item.uid)}: ${item.error}`).join(' ') });
      } else if (warnings.length) {
        setBanner({ kind: 'warning', title: 'Audit log not updated', message: warnings.join(' ') });
      }
      await refreshUsers().catch(() => setBanner({ kind: 'warning', title: 'List not refreshed', message: 'Reload the page to confirm the latest account list.' }));
    } catch (err) {
      setBanner({ kind: 'error', title: 'Accounts were not deleted', message: errorText(err, 'Could not delete the selected accounts.') });
    } finally { setBusy(false); }
  }

  const tabs: { id: SettingsTab; label: string; icon: IconName }[] = [
    { id: 'account', label: 'Account', icon: 'lock' },
    { id: 'preferences', label: 'Preferences', icon: 'settings' },
    ...(privileged ? [{ id: 'admin' as const, label: 'User management', icon: 'users' as const }] : []),
  ];
  const listedUsers = users.filter((user) => developer || user.role !== 'developer');
  const selectable = listedUsers.filter((user) => user.uid !== profile?.uid);
  const allSelected = selectable.length > 0 && selectable.every((user) => selected.includes(user.uid));

  return (
    <PageTemplate title="Settings" description="Manage your account and portal access.">
      {toast && <Toast title={toast.title} message={toast.message} onDismiss={() => setToast(null)} />}

      <div className="settings">
        <div className="tabs" role="tablist" aria-label="Settings sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`panel-${tab.id}`}
              className={activeTab === tab.id ? 'tab active' : 'tab'}
              onClick={() => selectTab(tab.id)}
            >
              <Icon name={tab.icon} size={17} /> {tab.label}
            </button>
          ))}
          {developer && (
            <button type="button" role="tab" className="tab" disabled aria-selected={false} title="In development">
              <Icon name="grid" size={17} /> Developer console <span className="tag">Soon</span>
            </button>
          )}
        </div>

        {activeTab === 'account' && (
          <section className="panel settings-panel" role="tabpanel" id="panel-account" aria-labelledby="tab-account">
            <header className="panel-header">
              <div>
                <h2>Your account</h2>
                <p className="muted">{profile?.email}</p>
              </div>
            </header>
            {error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></p>}
            {notice && <p className="alert alert-success" role="status"><Icon name="check" size={18} /><span>{notice}</span></p>}
            <form className="settings-form" onSubmit={saveUsername}>
              <label className="field">
                <span>Display name</span>
                <input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={100} required />
              </label>
              <div className="form-actions">
                <button className="button" disabled={busy || !username.trim() || username.trim() === profile?.displayName}>Save name</button>
              </div>
            </form>
            <div className="settings-row">
              <div>
                <strong>Password</strong>
                <p className="muted">We will email you a secure link to set a new password.</p>
              </div>
              <button className="button button-outline" type="button" disabled={busy} onClick={() => void resetPassword()}>
                <Icon name="mail" size={17} /> Send reset link
              </button>
            </div>
          </section>
        )}

        {activeTab === 'preferences' && profile && <PreferencesPanel uid={profile.uid} />}

        {privileged && activeTab === 'admin' && (
          <section className="panel settings-panel" role="tabpanel" id="panel-admin" aria-labelledby="tab-admin">
            <header className="panel-header">
              <div>
                <h2>Staff accounts</h2>
                <p className="muted">{listedUsers.length} account{listedUsers.length === 1 ? '' : 's'}</p>
              </div>
              <div className="panel-tools">
                {selected.length > 0 && (
                  <button type="button" className="button button-small button-danger" disabled={busy} onClick={() => void deleteSelected()}>
                    <Icon name="trash" size={16} /> Delete ({selected.length})
                  </button>
                )}
                <button type="button" className="button button-small" disabled={busy} onClick={() => openEditor()}>
                  <Icon name="plus" size={16} /> Add user
                </button>
              </div>
            </header>

            {banner && (
              <div className={`alert alert-${banner.kind}`} role={banner.kind === 'error' ? 'alert' : 'status'}>
                <Icon name="alert" size={18} />
                <span><strong>{banner.title}.</strong> {banner.message}</span>
                <button type="button" className="icon-button" onClick={() => setBanner(null)}><Icon name="close" size={16} label="Dismiss" /></button>
              </div>
            )}

            {sessionsError && <p className="field-hint" role="status">{sessionsError}</p>}

            <div className="table-scroll">
              <table className="user-table">
                <thead>
                  <tr>
                    <th scope="col" className="col-check">
                      <input
                        type="checkbox"
                        aria-label="Select all accounts"
                        checked={allSelected}
                        disabled={!selectable.length}
                        onChange={(event) => setSelected(event.target.checked ? selectable.map((user) => user.uid) : [])}
                      />
                    </th>
                    <th scope="col">Name</th>
                    <th scope="col">Role</th>
                    <th scope="col">Details</th>
                    <th scope="col">Last active</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {listedUsers.map((user) => (
                    <tr key={user.uid} className={selected.includes(user.uid) ? 'is-selected' : undefined}>
                      <td className="col-check">
                        <input
                          type="checkbox"
                          aria-label={`Select ${user.displayName}`}
                          disabled={user.uid === profile?.uid}
                          checked={selected.includes(user.uid)}
                          onChange={(event) => setSelected((old) => event.target.checked ? [...old, user.uid] : old.filter((id) => id !== user.uid))}
                        />
                      </td>
                      <td>
                        <span className="user-cell">
                          {user.photoURL
                            ? <span className="avatar"><ZoomableImage src={user.photoURL} alt={`Photo of ${user.displayName}`} /></span>
                            : <span className="avatar" aria-hidden="true">{user.displayName.charAt(0).toUpperCase()}</span>}
                          <span><strong>{user.displayName}{user.uid === profile?.uid && <span className="tag">You</span>}</strong><small>{user.email}</small></span>
                        </span>
                      </td>
                      <td><span className={`role-badge role-${user.role}`}>{roleName(user.role)}</span></td>
                      <td className="muted">{[user.position, user.advisory, ...(user.designation ?? [])].filter(Boolean).join(', ') || '—'}</td>
                      <td className="muted nowrap">
                        {(() => {
                          const seen = sessions.get(user.uid)?.lastSeenAt ?? 0;
                          return seen ? <time dateTime={new Date(seen).toISOString()}>{lastActiveFormat.format(seen)}</time> : 'No record';
                        })()}
                      </td>
                      <td>
                        <button className="icon-button" type="button" onClick={() => openEditor(user)} title="Edit account">
                          <Icon name="edit" size={17} label={`Edit ${user.displayName}`} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <UserEditor
              open={editorOpen}
              editing={editing}
              draft={draft}
              setDraft={setDraft}
              canAssignDeveloper={developer}
              error={editorError}
              busy={busy}
              onSubmit={saveUser}
              onClose={closeEditor}
            />
          </section>
        )}
      </div>
    </PageTemplate>
  );
}
