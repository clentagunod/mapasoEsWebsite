import { useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { DocumentFolder } from '../../../lib/documentStore';
import { formatDay } from '../../../lib/leaveCredits';
import type { FolderNotice } from './shared';

interface FolderCardProps {
  folder: DocumentFolder;
  /** Shows edit/delete controls and the submission count. */
  canManage: boolean;
  /** Shows the upload button and accepts dropped files. */
  canUpload: boolean;
  active: boolean;
  activeSubmissions: number;
  uploading: boolean;
  authorizing: boolean;
  progress: number;
  notice: FolderNotice | null;
  onOpen: () => void;
  onFiles: (files: FileList | File[]) => void;
  onUploadClick: (input: HTMLInputElement | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}

function subtitle({ canManage, canUpload, activeSubmissions }: Pick<FolderCardProps, 'canManage' | 'canUpload' | 'activeSubmissions'>) {
  if (canManage) return `${activeSubmissions} active submission${activeSubmissions === 1 ? '' : 's'}`;
  return canUpload ? 'Open or drop files to upload' : 'Open to view and download files';
}

export function FolderCard(props: FolderCardProps) {
  const { folder, canManage, canUpload, active, uploading, authorizing, progress, notice } = props;
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const classes = ['folder-card'];
  if (active) classes.push('is-active');
  if (dragging) classes.push('is-dragging');
  if (uploading) classes.push('is-uploading');

  const dropHandlers = canUpload ? {
    onDragOver: (event: DragEvent<HTMLElement>) => { event.preventDefault(); setDragging(true); },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      setDragging(false);
      props.onFiles(event.dataTransfer.files);
    },
  } : {};

  return (
    <article className={classes.join(' ')} style={{ '--folder-color': folder.color } as CSSProperties} {...dropHandlers}>
      <button type="button" className="folder-open" onClick={props.onOpen} aria-label={`Open folder ${folder.name}`}>
        <span className="folder-glyph"><Icon name="folder" size={22} /></span>
        <span className="folder-text">
          <strong>{folder.name}</strong>
          <small>{subtitle(props)}</small>
          {folder.kind === 'school-reports' && folder.required && (
            <small className="folder-required">
              <Icon name="clock" size={14} /> Required{folder.dueDate ? ` · due ${formatDay(folder.dueDate)}` : ''}
            </small>
          )}
        </span>
      </button>

      {(canUpload || canManage) && (
        <div className="folder-actions">
          {canUpload && (
            <>
              <input
                ref={input}
                type="file"
                multiple
                hidden
                disabled={uploading}
                onChange={(event) => { props.onFiles(Array.from(event.target.files ?? [])); event.target.value = ''; }}
              />
              <button type="button" className="button button-small button-soft" disabled={uploading || authorizing} onClick={() => props.onUploadClick(input.current)}>
                <Icon name="upload" size={16} /> {authorizing ? 'Connecting…' : 'Upload'}
              </button>
            </>
          )}
          {canManage && (
            <>
              <button type="button" className="icon-button" onClick={props.onEdit} title="Edit folder">
                <Icon name="edit" size={17} label={`Edit ${folder.name}`} />
              </button>
              <button type="button" className="icon-button icon-button-danger" onClick={props.onDelete} title="Remove folder">
                <Icon name="trash" size={17} label={`Remove ${folder.name}`} />
              </button>
            </>
          )}
        </div>
      )}

      {uploading && (
        <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={`Uploading to ${folder.name}`}>
          <span style={{ width: `${progress}%` }} />
          <small>Uploading {progress}%</small>
        </div>
      )}
      {notice && <p className={`folder-notice ${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
      {canUpload && <span className="folder-drop-hint" aria-hidden="true">Drop files to upload</span>}
    </article>
  );
}
