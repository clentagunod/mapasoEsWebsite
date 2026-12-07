import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { ZoomableImage } from '../../components/ui/ZoomableImage';
import { roleLabel } from '../../config/portal';
import { useAuth } from '../../features/auth/AuthContext';
import type { UserProfile } from '../../features/auth/types';
import { EMPLOYMENT_STATUSES, type EmploymentStatus, type PersonnelRecord } from '../../features/personnel/types';
import { listManagedUsers, type ManagedUser } from '../../lib/adminService';
import { recordAuditEvent } from '../../lib/auditService';
import {
  createFolder, removeFolder, updateFolder, watchFolders, watchSubmissions,
  type DocumentFolder, type SubmissionRecord,
} from '../../lib/documentStore';
import { DriveSetupNotice } from './documents/DriveSetupNotice';
import { FilePanel, FilePreview } from './documents/FilePanel';
import { FolderCard } from './documents/FolderCard';
import { FolderDialog } from './documents/FolderDialog';
import { draftFromFolder, emptyFolderDraft, errorText, folderFieldsFromDraft, type FolderDraft } from './documents/shared';
import { useFolderWorkspace } from './documents/useFolderWorkspace';
import { PersonnelStatusDialog } from './hr/PersonnelStatusDialog';
import { LeaveFormDialog } from './leave/LeaveFormDialog';
import { LeaveStatusPanel } from './leave/LeaveStatusPanel';
import { byNewest, useLeaveData } from './leave/useLeaveData';
import { formatDay } from '../../lib/leaveCredits';
import { personnelOf, watchPersonnel } from '../../lib/personnelStore';

const KIND = 'hr-matters';
/** List key for folders whose staff account no longer exists. */
const UNASSIGNED = '__unassigned__';

type Person = ManagedUser | UserProfile;

const initialOf = (name: string) => name.trim().charAt(0).toUpperCase() || '?';

const STATUS_TAG: Record<EmploymentStatus, string> = {
  Active: 'tag tag-success', 'Returned to service': 'tag tag-accent', Resigned: 'tag tag-muted', Transferred: 'tag tag-muted', Deceased: 'tag tag-muted',
};

function StatusTag({ record }: { record: PersonnelRecord }) {
  return (
    <span className={STATUS_TAG[record.status]} title={record.note || undefined}>
      {record.status}{record.effectiveDate ? ` · ${formatDay(record.effectiveDate)}` : ''}
    </span>
  );
}

function Avatar({ person, zoomable = false, large = false }: { person: Person; zoomable?: boolean; large?: boolean }) {
  const className = large ? 'avatar avatar-xl' : 'avatar';
  if (!person.photoURL) return <span className={className} aria-hidden="true">{initialOf(person.displayName)}</span>;
  return (
    <span className={className}>
      {zoomable
        ? <ZoomableImage src={person.photoURL} alt={`Photo of ${person.displayName}`} />
        : <img src={person.photoURL} alt="" />}
    </span>
  );
}

/** Profile summary shown above a staff member's folders. */
function StaffProfile({ person, folderCount, status, actions }: { person: Person; folderCount: number; status?: PersonnelRecord; actions?: ReactNode }) {
  return (
    <header className="hr-profile">
      <Avatar person={person} zoomable large />
      <div className="hr-profile-text">
        <h2>{person.displayName}</h2>
        <p>{person.position || roleLabel(person.role)}</p>
        {person.email && <p className="muted">{person.email}</p>}
        {(status || person.advisory || person.designation?.length) ? (
          <div className="person-tags">
            {status && <StatusTag record={status} />}
            {person.advisory && <span className="tag tag-accent">{person.advisory}</span>}
            {person.designation?.map((item) => <span className="tag" key={item}>{item}</span>)}
          </div>
        ) : null}
      </div>
      <div className="hr-profile-side">
        <span className="hr-folder-count"><strong>{folderCount}</strong> folder{folderCount === 1 ? '' : 's'}</span>
        {actions}
      </div>
    </header>
  );
}

export function HrMattersPage() {
  const auth = useAuth();
  const profile = auth.status === 'signedIn' ? auth.profile : null;
  const isAdmin = profile?.role === 'school_admin' || profile?.role === 'developer';

  const [staff, setStaff] = useState<ManagedUser[]>([]);
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [selectedUid, setSelectedUid] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentFolder | null>(null);
  const [draft, setDraft] = useState<FolderDraft>(emptyFolderDraft);
  const [dialogError, setDialogError] = useState('');
  const [leaveFormOpen, setLeaveFormOpen] = useState(false);
  const [personnel, setPersonnel] = useState<Map<string, PersonnelRecord>>(new Map());
  const [statusFilter, setStatusFilter] = useState<EmploymentStatus | ''>('');
  const [statusEditing, setStatusEditing] = useState<PersonnelRecord | null>(null);
  const leave = useLeaveData(profile, isAdmin);

  const people: Person[] = isAdmin ? staff : profile ? [profile] : [];
  const nameOf = (uid?: string) => people.find((person) => person.uid === uid)?.displayName ?? 'Unassigned';

  const workspace = useFolderWorkspace({ kind: KIND, profile, isAdmin, groupLabel: (folder) => nameOf(folder.staffUid), browseSubfolders: true });
  const { setError, setNotice, closeFolder } = workspace;

  // Staff see only their own folders; the query must match firestore.rules.
  useEffect(() => {
    if (!profile) return;
    const onError = (err: Error) => setError(err.message);
    const stopFolders = watchFolders(KIND, setFolders, onError, isAdmin ? undefined : profile.uid);
    const stopSubmissions = isAdmin ? watchSubmissions(KIND, setSubmissions, onError) : () => {};
    return () => { stopFolders(); stopSubmissions(); };
  }, [isAdmin, profile, setError]);

  useEffect(() => {
    if (!isAdmin) return;
    listManagedUsers()
      .then((users) => setStaff(
        users
          .filter((user) => user.role === 'teacher' || user.role === 'school_admin')
          .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      ))
      .catch((err) => setError(errorText(err, 'Could not load the staff list.')));
  }, [isAdmin, setError]);

  // Employment status is admin data; staff never see it here.
  useEffect(() => {
    if (!isAdmin) return;
    return watchPersonnel(setPersonnel, (err) => setError(err.message));
  }, [isAdmin, setError]);

  const foldersByStaff = useMemo(() => {
    const known = new Set(staff.map((person) => person.uid));
    const map = new Map<string, DocumentFolder[]>();
    for (const folder of folders) {
      const key = !isAdmin || (folder.staffUid && known.has(folder.staffUid)) ? folder.staffUid ?? UNASSIGNED : UNASSIGNED;
      map.set(key, [...(map.get(key) ?? []), folder]);
    }
    for (const list of map.values()) list.sort((a, b) => a.name.localeCompare(b.name));
    return map;
  }, [folders, staff, isAdmin]);

  const activeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of submissions) if (!record.deletedAt) counts.set(record.folderId, (counts.get(record.folderId) ?? 0) + 1);
    return counts;
  }, [submissions]);

  // Admins start on the first staff member; staff always see themselves.
  const currentUid = isAdmin ? (selectedUid || staff[0]?.uid || '') : profile?.uid ?? '';
  const currentPerson = people.find((person) => person.uid === currentUid) ?? null;
  const currentFolders = foldersByStaff.get(currentUid) ?? [];
  const unassignedCount = foldersByStaff.get(UNASSIGNED)?.length ?? 0;

  const visibleStaff = useMemo(() => {
    const term = search.trim().toLowerCase();
    return staff.filter((person) =>
      (!statusFilter || personnelOf(personnel, person.uid).status === statusFilter)
      && (!term || [person.displayName, person.email, person.position, person.advisory, ...(person.designation ?? [])]
        .some((value) => value?.toLowerCase().includes(term))));
  }, [staff, search, statusFilter, personnel]);

  function selectStaff(uid: string) {
    if (uid === currentUid) return;
    setSelectedUid(uid);
    closeFolder();
  }

  function openFolderDialog(folder?: DocumentFolder) {
    setEditing(folder ?? null);
    setDraft(folder ? draftFromFolder(folder) : emptyFolderDraft);
    setDialogError('');
    setDialogOpen(true);
  }

  async function saveFolder() {
    if (!isAdmin) return;
    const result = folderFieldsFromDraft(draft);
    if ('error' in result) { setDialogError(result.error); return; }
    if (!editing && !currentPerson) { setDialogError('Choose a staff member first.'); return; }
    const { fields } = result;
    setBusy(true); setDialogError('');
    try {
      if (editing) await updateFolder({ ...editing, ...fields });
      else await createFolder({ kind: KIND, sectionId: '', staffUid: currentUid, ...fields });
      void recordAuditEvent(editing ? 'FOLDER_UPDATE' : 'FOLDER_ADD', {
        sheet: 'documentFolders', recordId: editing?.id ?? fields.name,
        oldValue: editing ? { folderName: editing.name } : undefined, newValue: { folderName: fields.name, kind: KIND },
      });
      setDialogOpen(false);
      setNotice(editing ? `Folder “${fields.name}” updated.` : `Folder “${fields.name}” added for ${currentPerson?.displayName}.`);
      setEditing(null);
    } catch (err) { setDialogError(errorText(err, 'Could not save the folder.')); }
    finally { setBusy(false); }
  }

  function removeFolderConfirm(folder: DocumentFolder) {
    if (!window.confirm(`Remove “${folder.name}” from the portal? Its Google Drive contents will remain.`)) return;
    if (workspace.activeFolder?.id === folder.id) closeFolder();
    removeFolder(folder)
      .then(() => recordAuditEvent('FOLDER_DELETE', { sheet: 'documentFolders', recordId: folder.id, oldValue: { folderName: folder.name, kind: KIND }, newValue: { status: 'deleted' } }))
      .catch((err) => setError(errorText(err, 'Could not remove the folder.')));
  }

  function renderFolders(list: DocumentFolder[], emptyText: string) {
    const active = workspace.activeFolder;
    return (
      <>
        {list.length ? (
          <div className="folder-grid">
            {list.map((folder) => (
              <FolderCard
                key={folder.id}
                folder={folder}
                canManage={isAdmin}
                canUpload={isAdmin}
                active={active?.id === folder.id}
                activeSubmissions={activeCounts.get(folder.id) ?? 0}
                uploading={workspace.uploadingFolderId === folder.id}
                authorizing={workspace.authorizingFolderId === folder.id}
                progress={workspace.uploadProgress}
                notice={workspace.folderNotice?.folderId === folder.id ? workspace.folderNotice : null}
                onOpen={() => void workspace.openFolder(folder)}
                onFiles={(files) => void workspace.submitFiles(folder, files)}
                onUploadClick={(input) => void workspace.startManualUpload(folder, input)}
                onEdit={() => openFolderDialog(folder)}
                onDelete={() => removeFolderConfirm(folder)}
              />
            ))}
          </div>
        ) : (
          <p className="panel-empty">{emptyText}</p>
        )}
        {active && list.some((folder) => folder.id === active.id) && (
          <FilePanel
            folder={active}
            files={workspace.files}
            subfolders={workspace.subfolders}
            trail={workspace.trail}
            onOpenSubfolder={(subfolder) => void workspace.openSubfolder(subfolder)}
            onTrail={(index) => void workspace.goToLevel(index)}
            loading={workspace.loadingFiles}
            canManage={isAdmin}
            zipping={workspace.zipping}
            onClose={closeFolder}
            onPreview={workspace.setPreview}
            onDownload={(file) => void workspace.downloadOne(file)}
            onDelete={(file) => void workspace.deleteOne(file)}
            onZip={() => void workspace.downloadAll(active)}
          />
        )}
      </>
    );
  }

  const profileActions = currentPerson && (
    <div className="hr-profile-actions">
      {isAdmin && (
        <button className="button button-small button-outline" type="button" onClick={() => setStatusEditing(personnelOf(personnel, currentPerson.uid))}>
          <Icon name="users" size={16} /> Set status
        </button>
      )}
      {isAdmin && (
        <button className="button button-small button-outline" type="button" onClick={() => openFolderDialog()}>
          <Icon name="plus" size={16} /> New folder
        </button>
      )}
      <button className="button button-small" type="button" onClick={() => setLeaveFormOpen(true)}>
        <Icon name="calendar" size={16} /> File leave
      </button>
    </div>
  );

  const personLeave = useMemo(
    () => leave.applications.filter((item) => item.staffUid === currentUid).sort(byNewest),
    [leave.applications, currentUid],
  );

  let detail: ReactNode;
  if (isAdmin && currentUid === UNASSIGNED) {
    detail = (
      <section className="panel hr-detail">
        <header className="panel-header">
          <div>
            <h2>Unassigned folders</h2>
            <p className="muted">These folders belong to accounts that no longer exist. Edit or remove them.</p>
          </div>
        </header>
        {renderFolders(foldersByStaff.get(UNASSIGNED) ?? [], 'No unassigned folders.')}
      </section>
    );
  } else if (currentPerson) {
    detail = (
      <section className="panel hr-detail" aria-label={`Personnel files of ${currentPerson.displayName}`}>
        <StaffProfile
          person={currentPerson} folderCount={currentFolders.length} actions={profileActions}
          status={isAdmin ? personnelOf(personnel, currentPerson.uid) : undefined}
        />
        <LeaveStatusPanel
          staffUid={currentPerson.uid}
          group={leave.profileOf(currentPerson.uid).group}
          balances={leave.balancesOf(currentPerson.uid)}
          applications={personLeave}
          loading={leave.loading}
          error={leave.error}
        />
        <h3 className="hr-section-title">Personnel folders</h3>
        {!isAdmin && (
          <p className="alert alert-info">
            <Icon name="info" size={18} />
            <span>Your personnel files are managed by the school administrator. You can open the folders and subfolders, and preview or download files.</span>
          </p>
        )}
        {renderFolders(
          currentFolders,
          isAdmin ? 'No folders yet. Use “New folder” to add one for this staff member.' : 'No folders have been shared with you yet.',
        )}
      </section>
    );
  } else {
    detail = <Placeholder icon="users" title="No staff accounts">Staff accounts created in Settings will appear here.</Placeholder>;
  }

  return (
    <PageTemplate title="Personnel Records" description={isAdmin ? 'Personnel folders for each staff member.' : 'Your personnel files.'}>
      <div className="documents">
        <DriveSetupNotice />
        {workspace.error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{workspace.error}</span></p>}
        {workspace.notice && <p className="alert alert-success" role="status"><Icon name="check" size={18} /><span>{workspace.notice}</span></p>}

        {isAdmin ? (
          <div className="hr-layout">
            <aside className="panel hr-staff-list" aria-label="Staff members">
              <label className="input-icon hr-search">
                <Icon name="users" size={17} />
                <span className="sr-only">Search staff</span>
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${staff.length} staff`} />
              </label>
              <label className="field hr-status-filter">
                <span className="sr-only">Employment status</span>
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as EmploymentStatus | '')}>
                  <option value="">All statuses</option>
                  {EMPLOYMENT_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <ul>
                {visibleStaff.map((person) => {
                  const count = foldersByStaff.get(person.uid)?.length ?? 0;
                  const status = personnelOf(personnel, person.uid).status;
                  return (
                    <li key={person.uid}>
                      <button
                        type="button"
                        className={person.uid === currentUid ? 'hr-staff-item active' : 'hr-staff-item'}
                        aria-current={person.uid === currentUid}
                        onClick={() => selectStaff(person.uid)}
                      >
                        <Avatar person={person} />
                        <span className="hr-staff-item-text">
                          <strong>{person.displayName}</strong>
                          <small>{person.position || roleLabel(person.role)}{status !== 'Active' ? ` · ${status}` : ''}</small>
                        </span>
                        <span className="count" title={`${count} folder${count === 1 ? '' : 's'}`}>{count}</span>
                      </button>
                    </li>
                  );
                })}
                {!visibleStaff.length && (
                  <li className="muted hr-staff-empty">{search ? `No staff match “${search}”.` : `No staff are ${statusFilter}.`}</li>
                )}
                {unassignedCount > 0 && (
                  <li>
                    <button
                      type="button"
                      className={currentUid === UNASSIGNED ? 'hr-staff-item active' : 'hr-staff-item'}
                      onClick={() => selectStaff(UNASSIGNED)}
                    >
                      <span className="avatar" aria-hidden="true"><Icon name="alert" size={16} /></span>
                      <span className="hr-staff-item-text"><strong>Unassigned folders</strong><small>Owner account removed</small></span>
                      <span className="count">{unassignedCount}</span>
                    </button>
                  </li>
                )}
              </ul>
            </aside>
            {detail}
          </div>
        ) : detail}
      </div>

      <FolderDialog
        open={dialogOpen}
        editing={Boolean(editing)}
        context={editing ? `Belongs to ${nameOf(editing.staffUid)}` : currentPerson ? `For ${currentPerson.displayName}` : undefined}
        draft={draft}
        setDraft={setDraft}
        error={dialogError}
        busy={busy}
        onSubmit={() => void saveFolder()}
        onClose={() => { setDialogOpen(false); setEditing(null); }}
      />

      {profile && (
        <LeaveFormDialog
          open={leaveFormOpen}
          people={people}
          staffUid={currentPerson?.uid}
          editing={null}
          isAdmin={isAdmin}
          actor={profile}
          data={leave}
          onSaved={setNotice}
          onClose={() => setLeaveFormOpen(false)}
        />
      )}

      {profile && (
        <PersonnelStatusDialog
          record={statusEditing}
          name={statusEditing ? nameOf(statusEditing.uid) : ''}
          actorUid={profile.uid}
          onSaved={setNotice}
          onClose={() => setStatusEditing(null)}
        />
      )}

      {workspace.preview && <FilePreview file={workspace.preview} onClose={workspace.closePreview} />}
    </PageTemplate>
  );
}
