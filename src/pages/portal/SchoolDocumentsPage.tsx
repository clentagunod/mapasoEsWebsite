import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../../components/ui/Icon';
import { PageTemplate } from '../../components/ui/PageTemplate';
import { Placeholder } from '../../components/ui/Placeholder';
import { useAuth } from '../../features/auth/AuthContext';
import { recordAuditEvent } from '../../lib/auditService';
import {
  createFolder, createSection, removeFolder, removeSection, renameSection, updateFolder,
  watchFolders, watchSections, watchSubmissions,
  type DocumentFolder, type DocumentSection, type SubmissionRecord,
} from '../../lib/documentStore';
import { DriveSetupNotice } from './documents/DriveSetupNotice';
import { FilePanel, FilePreview } from './documents/FilePanel';
import { FolderCard } from './documents/FolderCard';
import { FolderDialog } from './documents/FolderDialog';
import { draftFromFolder, emptyFolderDraft, errorText, folderFieldsFromDraft, type FolderDraft } from './documents/shared';
import { useFolderWorkspace } from './documents/useFolderWorkspace';

export type SharedDocumentKind = 'school-reports' | 'school-materials';

const PAGE_COPY: Record<SharedDocumentKind, { title: string; description: string }> = {
  'school-reports': { title: 'School Reports', description: 'Submit reports to their folders and track what has been filed.' },
  'school-materials': { title: 'School Materials', description: 'Shared teaching and school materials, organized by section.' },
};

export function SchoolDocumentsPage({ kind }: { kind: SharedDocumentKind }) {
  const auth = useAuth();
  const profile = auth.status === 'signedIn' ? auth.profile : null;
  const isAdmin = profile?.role === 'school_admin' || profile?.role === 'developer';
  const copy = PAGE_COPY[kind];

  const [sections, setSections] = useState<DocumentSection[]>([]);
  const [folders, setFolders] = useState<DocumentFolder[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [sectionTitle, setSectionTitle] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogSectionId, setDialogSectionId] = useState('');
  const [editing, setEditing] = useState<DocumentFolder | null>(null);
  const [draft, setDraft] = useState<FolderDraft>(emptyFolderDraft);
  const [dialogError, setDialogError] = useState('');

  const workspace = useFolderWorkspace({
    kind,
    profile,
    isAdmin,
    groupLabel: (folder) => sections.find((item) => item.id === folder.sectionId)?.title ?? 'Section',
  });
  const { setError, setNotice, clearMessages } = workspace;

  useEffect(() => {
    const onError = (err: Error) => setError(err.message);
    const stopSections = watchSections(kind, setSections, onError);
    const stopFolders = watchFolders(kind, setFolders, onError);
    const stopSubmissions = isAdmin ? watchSubmissions(kind, setSubmissions, onError) : () => {};
    return () => { stopSections(); stopFolders(); stopSubmissions(); };
  }, [kind, isAdmin, setError]);

  const foldersBySection = useMemo(() => {
    const map = new Map<string, DocumentFolder[]>();
    for (const folder of folders) map.set(folder.sectionId, [...(map.get(folder.sectionId) ?? []), folder]);
    return map;
  }, [folders]);

  const activeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const record of submissions) if (!record.deletedAt) counts.set(record.folderId, (counts.get(record.folderId) ?? 0) + 1);
    return counts;
  }, [submissions]);

  async function saveSection(event: FormEvent) {
    event.preventDefault();
    const title = sectionTitle.trim();
    if (!title) return;
    setBusy(true); clearMessages();
    try {
      await createSection(kind, title);
      void recordAuditEvent('SECTION_ADD', { sheet: 'documentSections', recordId: title, newValue: { sectionTitle: title, kind } });
      setSectionTitle('');
      setNotice(`Section “${title}” created.`);
    } catch (err) { setError(errorText(err, 'Could not create the section.')); }
    finally { setBusy(false); }
  }

  function renameSectionPrompt(section: DocumentSection) {
    const next = window.prompt('Rename this section', section.title)?.trim();
    if (!next || next === section.title) return;
    renameSection(section.id, next)
      .then(() => recordAuditEvent('SECTION_UPDATE', { sheet: 'documentSections', recordId: section.id, oldValue: { sectionTitle: section.title }, newValue: { sectionTitle: next, kind } }))
      .catch((err) => setError(errorText(err, 'Could not rename the section.')));
  }

  function removeSectionConfirm(section: DocumentSection) {
    if (!window.confirm(`Remove “${section.title}” and its folder links? Files in Google Drive will not be deleted.`)) return;
    if (workspace.activeFolder?.sectionId === section.id) workspace.closeFolder();
    removeSection(section, folders)
      .then(() => recordAuditEvent('SECTION_DELETE', { sheet: 'documentSections', recordId: section.id, oldValue: { sectionTitle: section.title, kind }, newValue: { status: 'deleted' } }))
      .catch((err) => setError(errorText(err, 'Could not remove the section.')));
  }

  function openFolderDialog(sectionId: string, folder?: DocumentFolder) {
    setDialogSectionId(sectionId);
    setEditing(folder ?? null);
    setDraft(folder ? draftFromFolder(folder) : emptyFolderDraft);
    setDialogError('');
    setDialogOpen(true);
  }

  async function saveFolder() {
    const result = folderFieldsFromDraft(draft, kind === 'school-reports');
    if ('error' in result) { setDialogError(result.error); return; }
    const { fields } = result;
    setBusy(true); setDialogError('');
    try {
      if (editing) await updateFolder({ ...editing, ...fields });
      else await createFolder({ kind, sectionId: dialogSectionId, ...fields });
      void recordAuditEvent(editing ? 'FOLDER_UPDATE' : 'FOLDER_ADD', {
        sheet: 'documentFolders', recordId: editing?.id ?? fields.name,
        oldValue: editing ? { folderName: editing.name } : undefined, newValue: { folderName: fields.name, kind },
      });
      setDialogOpen(false);
      setNotice(editing ? `Folder “${fields.name}” updated.` : `Folder “${fields.name}” added.`);
      setEditing(null);
    } catch (err) { setDialogError(errorText(err, 'Could not save the folder.')); }
    finally { setBusy(false); }
  }

  function removeFolderConfirm(folder: DocumentFolder) {
    if (!window.confirm(`Remove “${folder.name}” from the portal? Its Google Drive contents will remain.`)) return;
    if (workspace.activeFolder?.id === folder.id) workspace.closeFolder();
    removeFolder(folder)
      .then(() => recordAuditEvent('FOLDER_DELETE', { sheet: 'documentFolders', recordId: folder.id, oldValue: { folderName: folder.name, kind }, newValue: { status: 'deleted' } }))
      .catch((err) => setError(errorText(err, 'Could not remove the folder.')));
  }

  const addSectionForm = isAdmin && (
    <form className="inline-form" onSubmit={saveSection}>
      <label className="sr-only" htmlFor="section-name">New section name</label>
      <input id="section-name" value={sectionTitle} onChange={(event) => setSectionTitle(event.target.value)} placeholder="New section name" maxLength={100} required />
      <button className="button" disabled={busy}><Icon name="plus" size={17} /> Add section</button>
    </form>
  );

  return (
    <PageTemplate title={copy.title} description={copy.description} actions={addSectionForm}>
      <div className="documents">
        <DriveSetupNotice />
        {workspace.error && <p className="alert alert-error" role="alert"><Icon name="alert" size={18} /><span>{workspace.error}</span></p>}
        {workspace.notice && <p className="alert alert-success" role="status"><Icon name="check" size={18} /><span>{workspace.notice}</span></p>}

        {sections.length ? sections.map((section) => {
          const sectionFolders = foldersBySection.get(section.id) ?? [];
          const active = workspace.activeFolder;
          return (
            <section className="doc-section" key={section.id}>
              <header className="doc-section-header">
                <div>
                  <h2>{section.title}</h2>
                  <span className="count">{sectionFolders.length} folder{sectionFolders.length === 1 ? '' : 's'}</span>
                </div>
                {isAdmin && (
                  <div className="doc-section-actions">
                    <button className="button button-small button-outline" type="button" onClick={() => openFolderDialog(section.id)}>
                      <Icon name="plus" size={16} /> New folder
                    </button>
                    <button type="button" className="icon-button" onClick={() => renameSectionPrompt(section)} title="Rename section">
                      <Icon name="edit" size={17} label={`Rename ${section.title}`} />
                    </button>
                    <button type="button" className="icon-button icon-button-danger" onClick={() => removeSectionConfirm(section)} title="Remove section">
                      <Icon name="trash" size={17} label={`Remove ${section.title}`} />
                    </button>
                  </div>
                )}
              </header>

              {sectionFolders.length ? (
                <div className="folder-grid">
                  {sectionFolders.map((folder) => (
                    <FolderCard
                      key={folder.id}
                      folder={folder}
                      canManage={isAdmin}
                      canUpload
                      active={active?.id === folder.id}
                      activeSubmissions={activeCounts.get(folder.id) ?? 0}
                      uploading={workspace.uploadingFolderId === folder.id}
                      authorizing={workspace.authorizingFolderId === folder.id}
                      progress={workspace.uploadProgress}
                      notice={workspace.folderNotice?.folderId === folder.id ? workspace.folderNotice : null}
                      onOpen={() => void workspace.openFolder(folder)}
                      onFiles={(list) => void workspace.submitFiles(folder, list)}
                      onUploadClick={(input) => void workspace.startManualUpload(folder, input)}
                      onEdit={() => openFolderDialog(section.id, folder)}
                      onDelete={() => removeFolderConfirm(folder)}
                    />
                  ))}
                </div>
              ) : (
                <p className="panel-empty">No folders yet.{isAdmin ? ' Use “New folder” to add one.' : ''}</p>
              )}

              {active && active.sectionId === section.id && (
                <FilePanel
                  folder={active}
                  files={workspace.files}
                  loading={workspace.loadingFiles}
                  canManage={isAdmin}
                  zipping={workspace.zipping}
                  onClose={workspace.closeFolder}
                  onPreview={workspace.setPreview}
                  onDownload={(file) => void workspace.downloadOne(file)}
                  onDelete={(file) => void workspace.deleteOne(file)}
                  onZip={() => void workspace.downloadAll(active)}
                />
              )}
            </section>
          );
        }) : (
          <Placeholder icon="folder" title="No sections yet">
            {isAdmin ? `Add a section above to start organizing ${copy.title.toLowerCase()}.` : 'Sections will appear here once an administrator creates them.'}
          </Placeholder>
        )}
      </div>

      <FolderDialog
        open={dialogOpen}
        editing={Boolean(editing)}
        context={sections.find((section) => section.id === dialogSectionId)?.title}
        withRequirement={kind === 'school-reports'}
        draft={draft}
        setDraft={setDraft}
        error={dialogError}
        busy={busy}
        onSubmit={() => void saveFolder()}
        onClose={() => { setDialogOpen(false); setEditing(null); }}
      />

      {workspace.preview && <FilePreview file={workspace.preview} onClose={workspace.closePreview} />}
    </PageTemplate>
  );
}
