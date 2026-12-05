import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../../../features/auth/types';
import { recordAuditEvent } from '../../../lib/auditService';
import { validateDocumentFile } from '../../../lib/documentNaming';
import { markSubmissionRecordsDeleted, recordSubmission, type DocumentFolder, type DocumentKind } from '../../../lib/documentStore';
import {
  authorizeDrive, deleteDriveFile, downloadDriveFile, downloadFolderZip, hasActiveDriveAuthorization,
  listDriveFiles, listDriveFolder, saveBlob, uploadDriveFile, type DriveFile,
} from '../../../lib/googleDrive';
import { errorText, type FolderNotice } from './shared';

interface Options {
  kind: DocumentKind;
  profile: UserProfile | null;
  /** Admins may delete Drive files. */
  isAdmin: boolean;
  /** Label stored with each submission record (section title, or staff name for HR). */
  groupLabel: (folder: DocumentFolder) => string;
  /** List Drive subfolders too, so users can open them. Uploads still go to the folder itself. */
  browseSubfolders?: boolean;
}

/**
 * Shared state and Google Drive actions for a page of document folders:
 * opening a folder, uploading, downloading, previewing, and deleting files.
 */
export function useFolderWorkspace({ kind, profile, isAdmin, groupLabel, browseSubfolders = false }: Options) {
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeFolder, setActiveFolder] = useState<DocumentFolder | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [subfolders, setSubfolders] = useState<DriveFile[]>([]);
  /** Drive subfolders opened below the active folder, outermost first. */
  const [trail, setTrail] = useState<DriveFile[]>([]);
  /** Increments on every listing so a slow, outdated response is ignored. */
  const listingRequest = useRef(0);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [preview, setPreview] = useState<DriveFile | null>(null);
  const [uploadingFolderId, setUploadingFolderId] = useState('');
  const [authorizingFolderId, setAuthorizingFolderId] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [folderNotice, setFolderNotice] = useState<FolderNotice | null>(null);

  const clearMessages = useCallback(() => { setError(''); setNotice(''); }, []);
  const closeFolder = useCallback(() => {
    listingRequest.current++;
    setActiveFolder(null); setTrail([]); setSubfolders([]); setLoadingFiles(false);
  }, []);
  const closePreview = useCallback(() => setPreview(null), []);

  useEffect(() => { setActiveFolder(null); setError(''); setNotice(''); }, [kind]);

  // Stop the browser from opening files dropped outside a folder card.
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => { window.removeEventListener('dragover', prevent); window.removeEventListener('drop', prevent); };
  }, []);

  async function loadLevel(driveFolderId: string) {
    const request = ++listingRequest.current;
    setFiles([]); setSubfolders([]); setLoadingFiles(true); clearMessages();
    try {
      await authorizeDrive();
      const listing = browseSubfolders
        ? await listDriveFolder(driveFolderId)
        : { files: await listDriveFiles(driveFolderId), folders: [] };
      if (request !== listingRequest.current) return;
      setFiles(listing.files); setSubfolders(listing.folders);
    } catch (err) {
      if (request === listingRequest.current) setError(errorText(err, 'Could not open the Drive folder.'));
    } finally {
      if (request === listingRequest.current) setLoadingFiles(false);
    }
  }

  async function openFolder(folder: DocumentFolder) {
    setActiveFolder(folder); setTrail([]);
    await loadLevel(folder.driveFolderId);
  }

  async function openSubfolder(subfolder: DriveFile) {
    if (!activeFolder) return;
    setTrail((current) => [...current, subfolder]);
    await loadLevel(subfolder.id);
  }

  /** Goes back up the trail. -1 returns to the folder itself. */
  async function goToLevel(index: number) {
    if (!activeFolder) return;
    const next = trail.slice(0, index + 1);
    setTrail(next);
    await loadLevel(next.length ? next[next.length - 1].id : activeFolder.driveFolderId);
  }

  async function submitFiles(folder: DocumentFolder, fileList: FileList | File[]) {
    if (!profile || uploadingFolderId) return;
    const selected = Array.from(fileList);
    if (!selected.length) return;
    const rejected = selected
      .map((file) => ({ file, reason: validateDocumentFile(file, folder.namingPattern, folder.acceptedTypes ?? []) }))
      .filter((item) => item.reason);
    const accepted = selected.filter((file) => !rejected.some((item) => item.file === file));
    const rejectedText = rejected.map((item) => `${item.file.name}: ${item.reason}`);

    clearMessages();
    if (!accepted.length) { setFolderNotice({ folderId: folder.id, type: 'error', text: rejectedText.join(' ') }); return; }
    setUploadingFolderId(folder.id); setUploadProgress(0); setFolderNotice(null);

    const failures: string[] = [];
    let uploadedCount = 0;
    try {
      await authorizeDrive();
      for (const file of accepted) {
        try {
          const uploaded = await uploadDriveFile(file, folder.driveFolderId, setUploadProgress);
          uploadedCount++;
          const size = Number(uploaded.size ?? file.size);
          void recordAuditEvent('FILE_UPLOAD', { sheet: 'documentSubmissions', recordId: uploaded.id, newValue: { fileName: uploaded.name, folderName: folder.name, kind, size } });
          try {
            await recordSubmission({
              kind, sectionId: folder.sectionId, sectionTitle: groupLabel(folder),
              folderId: folder.id, folderName: folder.name, fileId: uploaded.id, fileName: uploaded.name, mimeType: uploaded.mimeType,
              size, submittedBy: profile.uid, submittedByName: profile.displayName, submittedAt: Date.now(),
            });
          } catch (trackingError) {
            failures.push(`${file.name} was uploaded, but the tracker entry could not be saved: ${errorText(trackingError, 'Firestore error.')}`);
          }
        } catch (uploadError) {
          failures.push(`${file.name}: ${errorText(uploadError, 'Upload failed.')}`);
        }
      }
      // Uploads land in the folder itself, so refresh only when that level is showing.
      if (activeFolder?.id === folder.id && !trail.length) setFiles(await listDriveFiles(folder.driveFolderId));
      const summary = uploadedCount ? `Uploaded ${uploadedCount} file${uploadedCount === 1 ? '' : 's'}.` : '';
      setFolderNotice({
        folderId: folder.id,
        type: failures.length || rejected.length ? 'error' : 'success',
        text: [summary, ...failures, ...rejectedText].filter(Boolean).join(' '),
      });
    } catch (err) {
      setFolderNotice({ folderId: folder.id, type: 'error', text: errorText(err, 'Could not connect to Google Drive.') });
    } finally {
      setUploadingFolderId(''); setUploadProgress(0);
    }
  }

  async function startManualUpload(folder: DocumentFolder, input: HTMLInputElement | null) {
    if (uploadingFolderId || authorizingFolderId || !input) return;
    if (hasActiveDriveAuthorization()) { input.click(); return; }
    // The Google consent popup consumes the click, so the file picker needs a second click.
    setAuthorizingFolderId(folder.id);
    setFolderNotice({ folderId: folder.id, type: 'success', text: 'Approve Google Drive access in the popup, then click Upload again.' });
    try {
      await authorizeDrive();
      setFolderNotice({ folderId: folder.id, type: 'success', text: 'Google Drive connected. Click Upload to choose files.' });
    } catch (err) {
      setFolderNotice({ folderId: folder.id, type: 'error', text: errorText(err, 'Google Drive authorization failed.') });
    } finally {
      setAuthorizingFolderId('');
    }
  }

  async function downloadOne(file: DriveFile) {
    try {
      const result = await downloadDriveFile(file);
      saveBlob(result.blob, result.name);
    } catch (err) { setError(errorText(err, 'Download failed.')); }
  }

  async function downloadAll(folder: DocumentFolder) {
    setZipping(true);
    try { await downloadFolderZip(files, trail.length ? trail[trail.length - 1].name : folder.name); }
    catch (err) { setError(errorText(err, 'Could not prepare the download.')); }
    finally { setZipping(false); }
  }

  async function deleteOne(file: DriveFile) {
    if (!isAdmin || !window.confirm(`Delete “${file.name}” from Google Drive? The tracker keeps a record of the deletion.`)) return;
    clearMessages();
    try {
      await deleteDriveFile(file.id);
      void recordAuditEvent('FILE_DELETE', { sheet: 'documentSubmissions', recordId: file.id, oldValue: { fileName: file.name, folderName: activeFolder?.name ?? '' }, newValue: { status: 'deleted' } });
      setFiles((current) => current.filter((item) => item.id !== file.id));
      try {
        const marked = profile ? await markSubmissionRecordsDeleted(file.id, kind, profile.uid, profile.displayName) : 0;
        setNotice(marked ? `Deleted “${file.name}”. The deletion was recorded in the tracker.` : `Deleted “${file.name}”. It had no tracker entry.`);
      } catch (trackingError) {
        setError(`The file was deleted from Drive, but the tracker could not be updated. Make sure the latest firestore.rules are published. ${errorText(trackingError, '')}`);
      }
    } catch (err) {
      setError(errorText(err, 'Could not delete the Drive file.'));
    }
  }

  return {
    error, setError, notice, setNotice, clearMessages,
    activeFolder, files, subfolders, trail, loadingFiles, zipping, preview, setPreview, closePreview,
    uploadingFolderId, authorizingFolderId, uploadProgress, folderNotice,
    openFolder, openSubfolder, goToLevel, closeFolder, submitFiles, startManualUpload, downloadOne, downloadAll, deleteOne,
  };
}
