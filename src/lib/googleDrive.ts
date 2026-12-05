const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
export interface DriveFile { id: string; name: string; mimeType: string; size?: string; webViewLink?: string; modifiedTime?: string }
interface GoogleWindow extends Window {
  google?: { accounts?: { oauth2?: { initTokenClient(options: {
    client_id: string; scope: string;
    prompt?: string;
    callback: (response: { access_token?: string; expires_in?: number; error?: string }) => void;
    error_callback?: (error: { message?: string }) => void;
  }): { requestAccessToken(): void } } } };
}
let token = '';
let expiresAt = 0;
let gisLoader: Promise<void> | null = null;
export const googleDriveReady = Boolean(CLIENT_ID);
export function hasActiveDriveAuthorization() {
  return Boolean(token && Date.now() < expiresAt);
}

/**
 * Loads Google Identity Services once. The portal calls this on mount so the
 * script is ready before a click needs to open the consent popup; public pages
 * never load it.
 */
export function loadGoogleIdentity(): Promise<void> {
  if ((window as GoogleWindow).google?.accounts?.oauth2) return Promise.resolve();
  gisLoader ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoader = null;
      script.remove();
      reject(new Error('Could not load Google sign-in. Check your connection and try again.'));
    };
    document.head.append(script);
  });
  return gisLoader;
}

/** Drive IDs only contain these characters; anything else is rejected before it reaches a query. */
const isDriveId = (id: string) => /^[\w-]{10,200}$/.test(id);

export async function authorizeDrive(): Promise<void> {
  if (hasActiveDriveAuthorization()) return;
  if (CLIENT_ID) await loadGoogleIdentity();
  return new Promise((resolve, reject) => {
    const google = (window as GoogleWindow).google;
    if (!CLIENT_ID || !google?.accounts?.oauth2) {
      reject(new Error('Google Drive is not configured. Add VITE_GOOGLE_CLIENT_ID and complete the Google setup guide.'));
      return;
    }
    google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: DRIVE_SCOPE,
      prompt: '',
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error || 'Google Drive authorization failed.'));
          return;
        }
        token = response.access_token;
        expiresAt = Date.now() + ((response.expires_in ?? 3600) - 60) * 1000;
        resolve();
      },
      error_callback: (error) => reject(new Error(error.message || 'Google sign-in was closed.')),
    }).requestAccessToken();
  });
}

async function requestHeaders() {
  await authorizeDrive();
  return { Authorization: 'Bearer ' + token };
}

async function throwDriveError(response: Response): Promise<never> {
  const data = await response.json().catch(() => null);
  throw new Error(data?.error?.message || 'Google Drive returned ' + response.status + '.');
}

const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';

export async function listDriveFiles(folderId: string): Promise<DriveFile[]> {
  return (await listDriveFolder(folderId)).files;
}

/** Lists a Drive folder's direct subfolders and files, each sorted by name. */
export async function listDriveFolder(folderId: string): Promise<{ folders: DriveFile[]; files: DriveFile[] }> {
  const all = await listDriveChildren(folderId);
  return {
    folders: all.filter((item) => item.mimeType === DRIVE_FOLDER_MIME),
    files: all.filter((item) => item.mimeType !== DRIVE_FOLDER_MIME),
  };
}

async function listDriveChildren(folderId: string): Promise<DriveFile[]> {
  if (!isDriveId(folderId)) throw new Error('This folder has an invalid Google Drive link. Ask an administrator to update it.');
  const headers = await requestHeaders();
  const all: DriveFile[] = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q: "'" + folderId + "' in parents and trashed = false",
      fields: 'nextPageToken,files(id,name,mimeType,size,webViewLink,modifiedTime)',
      pageSize: '1000', orderBy: 'name', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const response = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers });
    if (!response.ok) await throwDriveError(response);
    const data = await response.json() as { files?: DriveFile[]; nextPageToken?: string };
    all.push(...(data.files ?? []));
    pageToken = data.nextPageToken ?? '';
  } while (pageToken);
  return all;
}

export async function uploadDriveFile(file: File, folderId: string, onProgress?: (percent: number) => void): Promise<DriveFile> {
  if (!isDriveId(folderId)) throw new Error('This folder has an invalid Google Drive link. Ask an administrator to update it.');
  const headers = await requestHeaders();
  const start = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,mimeType,size,webViewLink,modifiedTime', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': file.type || 'application/octet-stream', 'X-Upload-Content-Length': String(file.size) },
    body: JSON.stringify({ name: file.name, parents: [folderId] }),
  });
  if (!start.ok) await throwDriveError(start);
  const uploadUrl = start.headers.get('Location');
  if (!uploadUrl) throw new Error('Google Drive did not return an upload session.');
  const xhr = new XMLHttpRequest();
  return new Promise((resolve, reject) => {
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(Math.round(event.loaded / event.total * 100)); };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        try { reject(new Error(JSON.parse(xhr.responseText)?.error?.message || 'Upload failed (' + xhr.status + ').')); }
        catch { reject(new Error('Upload failed (' + xhr.status + ').')); }
        return;
      }
      try { resolve(JSON.parse(xhr.responseText) as DriveFile); }
      catch { reject(new Error('Google Drive returned an unreadable upload response.')); }
    };
    xhr.send(file);
  });
}

export async function downloadDriveFile(file: DriveFile): Promise<{ name: string; blob: Blob }> {
  const headers = await requestHeaders();
  const googleMime = file.mimeType.startsWith('application/vnd.google-apps.');
  const url = googleMime
    ? 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id) + '/export?mimeType=application/pdf'
    : 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id) + '?alt=media';
  const response = await fetch(url, { headers });
  if (!response.ok) await throwDriveError(response);
  return { name: googleMime && !file.name.toLowerCase().endsWith('.pdf') ? file.name + '.pdf' : file.name, blob: await response.blob() };
}

/** Google's embeddable viewer URL for a Drive file. */
export const drivePreviewUrl = (fileId: string) => 'https://drive.google.com/file/d/' + encodeURIComponent(fileId) + '/preview';

/** Saves a Blob through a temporary object URL. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = fileName; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function deleteDriveFile(fileId: string) {
  const headers = await requestHeaders();
  const response = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(fileId) + '?supportsAllDrives=true', {
    method: 'DELETE',
    headers,
  });
  if (!response.ok) await throwDriveError(response);
}

function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function asArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export async function downloadFolderZip(files: DriveFile[], zipName: string) {
  const encoder = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const downloaded = await downloadDriveFile(file);
    const data = new Uint8Array(await downloaded.blob.arrayBuffer());
    const name = encoder.encode(downloaded.name);
    const crc = crc32(data);
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x800, true);
    view.setUint32(14, crc, true); view.setUint32(18, data.length, true); view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true); header.set(name, 30);
    local.push(header, data);
    const entry = new Uint8Array(46 + name.length);
    const entryView = new DataView(entry.buffer);
    entryView.setUint32(0, 0x02014b50, true); entryView.setUint16(4, 20, true); entryView.setUint16(6, 20, true);
    entryView.setUint16(8, 0x800, true); entryView.setUint32(16, crc, true); entryView.setUint32(20, data.length, true); entryView.setUint32(24, data.length, true);
    entryView.setUint16(28, name.length, true); entryView.setUint32(42, offset, true); entry.set(name, 46);
    central.push(entry);
    offset += header.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true); endView.setUint16(8, files.length, true); endView.setUint16(10, files.length, true);
  endView.setUint32(12, centralSize, true); endView.setUint32(16, offset, true);
  const blob = new Blob([...local, ...central, end].map(asArrayBuffer), { type: 'application/zip' });
  saveBlob(blob, zipName + '.zip');
}
