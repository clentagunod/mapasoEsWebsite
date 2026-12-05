import { useEffect, useRef, type CSSProperties } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { DocumentFolder } from '../../../lib/documentStore';
import { drivePreviewUrl, type DriveFile } from '../../../lib/googleDrive';
import { fileBadge, readableSize } from './shared';

interface FilePanelProps {
  folder: DocumentFolder;
  files: DriveFile[];
  loading: boolean;
  /** Admins can open the folder in Drive and delete files. */
  canManage: boolean;
  zipping: boolean;
  onClose: () => void;
  onPreview: (file: DriveFile) => void;
  onDownload: (file: DriveFile) => void;
  onDelete: (file: DriveFile) => void;
  onZip: () => void;
  /** Drive subfolders at the current level. Pass with the handlers below to allow browsing. */
  subfolders?: DriveFile[];
  /** Subfolders opened below `folder`, outermost first. */
  trail?: DriveFile[];
  onOpenSubfolder?: (subfolder: DriveFile) => void;
  /** Jumps back to a trail entry. -1 is the folder itself. */
  onTrail?: (index: number) => void;
}

export function FilePanel({ folder, files, loading, canManage, zipping, subfolders = [], trail = [], ...actions }: FilePanelProps) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => { panel.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [folder.id]);
  const { onOpenSubfolder, onTrail } = actions;
  const levelName = trail.length ? trail[trail.length - 1].name : folder.name;

  return (
    <section ref={panel} className="file-panel" style={{ '--folder-color': folder.color } as CSSProperties} aria-label={`Files in ${folder.name}`}>
      <header className="file-panel-header">
        <h3><Icon name="folder" size={18} /> {folder.name}</h3>
        <div className="file-panel-tools">
          {canManage && (
            <a className="button button-small button-outline" href={folder.driveLink} target="_blank" rel="noopener noreferrer">
              <Icon name="external" size={15} /> Open in Drive
            </a>
          )}
          <button className="button button-small button-outline" type="button" disabled={zipping || !files.length} onClick={actions.onZip}>
            <Icon name="download" size={15} /> {zipping ? 'Preparing…' : 'Download all'}
          </button>
          <button className="icon-button" type="button" onClick={actions.onClose} title="Close folder">
            <Icon name="close" size={18} label="Close folder" />
          </button>
        </div>
      </header>

      {trail.length > 0 && onTrail && (
        <nav className="file-trail" aria-label="Folder path">
          <ol>
            <li><button type="button" className="file-trail-link" onClick={() => onTrail(-1)}>{folder.name}</button></li>
            {trail.map((item, index) => (
              <li key={item.id}>
                <Icon name="chevronRight" size={14} />
                {index === trail.length - 1
                  ? <span aria-current="location">{item.name}</span>
                  : <button type="button" className="file-trail-link" onClick={() => onTrail(index)}>{item.name}</button>}
              </li>
            ))}
          </ol>
        </nav>
      )}

      {loading ? (
        <p className="panel-empty"><span className="spinner spinner-small" aria-hidden="true" /> Connecting to Google Drive…</p>
      ) : files.length || (subfolders.length && onOpenSubfolder) ? (
        <div className="table-scroll">
          <table className="file-table">
            <caption className="sr-only">Contents of {levelName}</caption>
            <thead>
              <tr><th scope="col">Name</th><th scope="col">Modified</th><th scope="col">Size</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {onOpenSubfolder && subfolders.map((subfolder) => (
                <tr key={subfolder.id} className="file-row-folder">
                  <td>
                    <button type="button" className="file-name file-folder-link" onClick={() => onOpenSubfolder(subfolder)}>
                      <span className="file-badge file-badge-folder" aria-hidden="true"><Icon name="folder" size={16} /></span>
                      <span title={subfolder.name}>{subfolder.name}</span>
                    </button>
                  </td>
                  <td>{subfolder.modifiedTime ? new Date(subfolder.modifiedTime).toLocaleDateString() : '—'}</td>
                  <td>Folder</td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-button" type="button" onClick={() => onOpenSubfolder(subfolder)} title="Open folder">
                        <Icon name="chevronRight" size={17} label={`Open ${subfolder.name}`} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {files.map((file) => (
                <tr key={file.id}>
                  <td>
                    <span className="file-name">
                      <span className="file-badge" aria-hidden="true">{fileBadge(file.mimeType, file.name)}</span>
                      <span title={file.name}>{file.name}</span>
                    </span>
                  </td>
                  <td>{file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString() : '—'}</td>
                  <td>{file.size ? readableSize(Number(file.size)) : '—'}</td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-button" type="button" onClick={() => actions.onPreview(file)} title="Preview">
                        <Icon name="eye" size={17} label={`Preview ${file.name}`} />
                      </button>
                      <button className="icon-button" type="button" onClick={() => actions.onDownload(file)} title="Download">
                        <Icon name="download" size={17} label={`Download ${file.name}`} />
                      </button>
                      {canManage && (
                        <button className="icon-button icon-button-danger" type="button" onClick={() => actions.onDelete(file)} title="Delete from Drive">
                          <Icon name="trash" size={17} label={`Delete ${file.name}`} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="panel-empty">{trail.length ? 'This subfolder is empty.' : 'This folder has no files yet.'}</p>
      )}
    </section>
  );
}

/** Full-screen read-only viewer using Google's embedded Drive preview. */
export function FilePreview({ file, onClose }: { file: DriveFile; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="preview-backdrop" role="dialog" aria-modal="true" aria-label={`Preview of ${file.name}`} onClick={onClose}>
      <div className="preview" onClick={(event) => event.stopPropagation()}>
        <header>
          <strong title={file.name}>{file.name}</strong>
          <button className="icon-button" type="button" onClick={onClose} autoFocus>
            <Icon name="close" label="Close preview" />
          </button>
        </header>
        <iframe title={`Preview of ${file.name}`} src={drivePreviewUrl(file.id)} allow="autoplay" />
      </div>
    </div>
  );
}
