import { config } from '../../../config/config';
import { patternError } from '../../../lib/documentNaming';
import type { DocumentFolder, ReportAudience } from '../../../lib/documentStore';

/** Starting color for new folders. Saved folders keep their own color. */
export const DEFAULT_FOLDER_COLOR = config.theme.primary;

/** Editable fields of the folder dialog. Where the folder belongs is tracked by the page. */
export interface FolderDraft {
  name: string;
  color: string;
  link: string;
  pattern: string;
  types: string[];
  /** Required-report settings, used by School Reports folders only. */
  required: boolean;
  requiredFor: ReportAudience;
  periodStart: string;
  dueDate: string;
}

export const emptyFolderDraft: FolderDraft = {
  name: '', color: DEFAULT_FOLDER_COLOR, link: '', pattern: '', types: [],
  required: false, requiredFor: 'teachers', periodStart: '', dueDate: '',
};

export const draftFromFolder = (folder: DocumentFolder): FolderDraft => ({
  name: folder.name,
  color: folder.color,
  link: folder.driveLink,
  pattern: folder.namingPattern ?? '',
  types: folder.acceptedTypes ?? [],
  required: Boolean(folder.required),
  requiredFor: folder.requiredFor ?? 'teachers',
  periodStart: folder.periodStart ?? '',
  dueDate: folder.dueDate ?? '',
});

export type FolderNotice = { folderId: string; text: string; type: 'success' | 'error' };

/** Extracts the folder ID from a Google Drive folder URL, or returns '' when the URL is not one. */
export function driveFolderId(link: string) {
  try {
    const url = new URL(link);
    if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com') return '';
    return url.pathname.match(/\/folders\/([\w-]+)/)?.[1] ?? '';
  } catch {
    return '';
  }
}

export type FolderFields = Pick<DocumentFolder, 'name' | 'color' | 'driveLink' | 'driveFolderId' | 'namingPattern' | 'acceptedTypes'>
  & Partial<Pick<DocumentFolder, 'required' | 'requiredFor' | 'periodStart' | 'dueDate'>>;

/**
 * Validates the dialog input and converts it to the stored folder fields.
 * `withRequirement` adds the required-report settings (School Reports folders).
 */
export function folderFieldsFromDraft(draft: FolderDraft, withRequirement = false): { error: string } | { fields: FolderFields } {
  const id = driveFolderId(draft.link.trim());
  if (!id) return { error: 'Enter a Google Drive folder link, for example https://drive.google.com/drive/folders/…' };
  const namingError = patternError(draft.pattern.trim());
  if (namingError) return { error: namingError };
  if (withRequirement && draft.required && draft.periodStart && draft.dueDate && draft.dueDate < draft.periodStart) {
    return { error: 'The due date must be on or after the date uploads start counting.' };
  }
  const requirement = withRequirement ? {
    required: draft.required, requiredFor: draft.requiredFor,
    periodStart: draft.required ? draft.periodStart : '', dueDate: draft.required ? draft.dueDate : '',
  } : {};
  return {
    fields: {
      name: draft.name.trim(),
      color: /^#[0-9a-f]{6}$/i.test(draft.color) ? draft.color : DEFAULT_FOLDER_COLOR,
      driveLink: draft.link.trim(),
      driveFolderId: id,
      namingPattern: draft.pattern.trim(),
      acceptedTypes: draft.types,
      ...requirement,
    },
  };
}

export const readableSize = (size: number) =>
  size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

export function fileBadge(mimeType: string, name: string) {
  if (mimeType.includes('pdf')) return 'PDF';
  const extension = name.split('.').pop()?.toUpperCase() ?? '';
  return extension.length > 0 && extension.length <= 4 ? extension : 'FILE';
}

export const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
